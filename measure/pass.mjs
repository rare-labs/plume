import { getDomain } from "tldts";
import { RequestLedger } from "./ledger.mjs";
import {
  END_OF_LOAD,
  MIN_PAGE_BYTES,
  NETWORK,
  PASSES,
  PROFILES,
  decideCutoff,
  isSplit,
  median,
  needsExtraPasses,
  region,
  spread,
  userAgentFor,
  userAgentMetadataFor,
} from "./protocol.mjs";

const realClock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * Resolves "quiet" once the ledger has had no non-media request in flight for quietMs,
 * or "cap" when the clock reaches `until`.
 */
export async function waitForQuiet(
  ledger,
  { until, quietMs = END_OF_LOAD.quietMs, pollMs = END_OF_LOAD.pollMs, clock = realClock },
) {
  let quietSince = null;
  for (;;) {
    const at = clock.now();
    if (ledger.inFlight() === 0) {
      quietSince ??= at;
      if (at - quietSince >= quietMs) return "quiet";
    } else {
      quietSince = null;
    }
    if (at >= until) return "cap";
    await clock.sleep(Math.max(1, Math.min(pollMs, until - at)));
  }
}

const CONSENT_PATTERN = "cookie|consent|didomi|onetrust|cmp|gdpr|axeptio|usercentrics|cookiebot|trustarc|quantcast";

async function consentBannerSeen(page) {
  try {
    return await page.evaluate((source) => {
      const pattern = new RegExp(source, "i");
      const visible = (element) => {
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
        const box = element.getBoundingClientRect();
        return box.width * box.height > 4_000;
      };
      const candidates = document.querySelectorAll("[id], [class], [aria-label], iframe[src]");
      for (const element of candidates) {
        const label = `${element.id} ${element.getAttribute("class") || ""} ${element.getAttribute("aria-label") || ""} ${element.getAttribute("src") || ""}`;
        if (pattern.test(label) && visible(element)) return true;
      }
      return false;
    }, CONSENT_PATTERN);
  } catch {
    return null;
  }
}

const BOT_WALLS = [
  { vendor: "imperva", html: /_Incapsula_Resource|incapsula/i, header: (h) => "x-iinfo" in h },
  {
    vendor: "cloudflare",
    html: /\/cdn-cgi\/challenge-platform|cf-chl-/i,
    header: (h) => h["cf-mitigated"] === "challenge",
  },
  { vendor: "datadome", html: /captcha-delivery\.com|datadome/i, header: (h) => "x-datadome" in h },
  { vendor: "perimeterx", html: /px-captcha|perimeterx/i, header: () => false },
  { vendor: "akamai", html: /bm-verify|_abck/i, header: () => false },
];

/**
 * A bot-protection challenge served instead of the site: a vendor marker on a page with no navigation and
 * almost no text. Real pages served through the same vendors have links and text, so they are not flagged.
 */
export function classifyBotWall({ html = "", headers = {}, linkCount = 0, textLength = 0 }) {
  if (linkCount > 2 || textLength > 400) return null;
  const lower = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  return BOT_WALLS.find((wall) => wall.html.test(html) || wall.header(lower))?.vendor ?? null;
}

async function pageShape(page) {
  try {
    return await page.evaluate(() => ({
      html: document.documentElement.outerHTML.slice(0, 200_000),
      linkCount: document.querySelectorAll("a[href]").length,
      textLength: (document.body?.innerText || "").trim().length,
    }));
  } catch {
    return { html: "", linkCount: 0, textLength: 0 };
  }
}

async function collectLinks(page) {
  try {
    return await page.evaluate(() => {
      const root = document.querySelector("header, nav") || document.body;
      return [...root.querySelectorAll("a[href]")].map((anchor) => anchor.href);
    });
  } catch {
    return [];
  }
}

async function scrollPage(page, deadline, clock) {
  let steps = 0;
  for (; steps < END_OF_LOAD.scrollMaxViewports; steps += 1) {
    if (clock.now() >= deadline) break;
    const atBottom = await page
      .evaluate(() => {
        window.scrollBy(0, window.innerHeight);
        const root = document.scrollingElement || document.documentElement;
        return window.scrollY + window.innerHeight >= root.scrollHeight - 2;
      })
      .catch(() => true);
    await clock.sleep(END_OF_LOAD.scrollIntervalMs);
    if (atBottom) {
      steps += 1;
      break;
    }
  }
  return steps;
}

/**
 * One PLv1 pass: fresh incognito context, cache off, throttled network, load + quiet + scroll + quiet.
 * @returns {Promise<object>} pass summary
 */
export async function runPass(browser, url, options = {}) {
  const { profile = "desktop", ua = "chrome", siteUrl = url, wantLinks = false, clock = realClock } = options;
  const viewport = PROFILES[profile];
  const chromeVersion = await browser.version();
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const client = await page.createCDPSession();
  const ledger = new RequestLedger();
  const siteDomain = getDomain(siteUrl);
  const isThirdParty = (requestUrl) => {
    const domain = getDomain(requestUrl);
    return Boolean(domain && siteDomain && domain !== siteDomain);
  };
  const result = {
    url,
    profile,
    ua,
    region: region(),
    chromeVersion,
    measuredAt: new Date().toISOString(),
  };
  try {
    await client.send("Network.enable");
    await client.send("Network.setCacheDisabled", { cacheDisabled: true });
    await client.send("Network.setBypassServiceWorker", { bypass: true });
    await client.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: NETWORK.latencyMs,
      downloadThroughput: NETWORK.downloadBitsPerSecond / 8,
      uploadThroughput: NETWORK.uploadBitsPerSecond / 8,
    });
    await client.send("Emulation.setCPUThrottlingRate", { rate: NETWORK.cpuThrottling });
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: viewport.deviceScaleFactor,
      mobile: viewport.mobile,
    });
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: viewport.mobile });
    await client.send("Emulation.setUserAgentOverride", {
      userAgent: userAgentFor(profile, ua, chromeVersion),
      userAgentMetadata: userAgentMetadataFor(profile, chromeVersion),
    });
    ledger.attach(client, clock.now);
    options.onClient?.(client, ledger);

    const start = clock.now();
    const settleUntil = start + END_OF_LOAD.settleCapMs;
    const hardUntil = start + END_OF_LOAD.hardCapMs;
    let navigationError = null;
    await page
      .goto(url, { waitUntil: "load", timeout: END_OF_LOAD.settleCapMs })
      .catch((error) => (navigationError = String(error.message || error)));
    const settle = clock.now() >= settleUntil ? "cap" : await waitForQuiet(ledger, { until: settleUntil, clock });
    const consent = await consentBannerSeen(page);
    const links = wantLinks ? await collectLinks(page) : undefined;
    const scrolls = await scrollPage(page, hardUntil, clock);
    const afterScrollUntil = Math.min(clock.now() + END_OF_LOAD.afterScrollCapMs, hardUntil);
    const afterWait =
      clock.now() >= afterScrollUntil ? "cap" : await waitForQuiet(ledger, { until: afterScrollUntil, clock });
    const afterScroll = afterWait === "quiet" ? "quiet" : afterScrollUntil === hardUntil ? "cap30" : "cap10";
    ledger.close();
    const durationMs = clock.now() - start;

    const counts = ledger.snapshot(isThirdParty);
    const botWall = classifyBotWall({ ...(await pageShape(page)), headers: ledger.documentHeaders || {} });
    Object.assign(result, counts, {
      cutoff: decideCutoff({ settle, afterScroll }),
      phases: { settle, afterScroll, scrolls },
      durationMs,
      consentBannerSeen: consent,
      documentHeaders: ledger.documentHeaders || {},
      navigationError,
      botWall,
      ok: counts.total >= MIN_PAGE_BYTES && !botWall,
      error: botWall
        ? `Bot protection (${botWall}) served a challenge page instead of the site.`
        : counts.total < MIN_PAGE_BYTES
          ? "Page was under the minimum size; treated as a block page."
          : undefined,
      links,
    });
  } catch (error) {
    ledger.close();
    Object.assign(result, { ok: false, total: 0, error: String(error.message || error) });
  } finally {
    await context.close().catch(() => {});
  }
  return result;
}

/** Runs the passes for one URL and profile and reduces them to medians. */
export async function measureUrl(browser, url, options = {}) {
  const passes = [];
  const base = options.passes ?? PASSES.base;
  for (let index = 0; index < base; index += 1) {
    passes.push(await runPass(browser, url, { ...options, wantLinks: options.wantLinks && index === 0 }));
    if (passes[0].botWall) break;
  }
  const firstTotals = passes.filter((pass) => pass.ok).map((pass) => pass.total);
  const unstable = firstTotals.length >= 2 && needsExtraPasses(firstTotals);
  if (unstable) {
    for (let index = 0; index < PASSES.extra; index += 1) passes.push(await runPass(browser, url, options));
  }
  return summarizePasses(url, passes, unstable);
}

export function summarizePasses(url, passes, unstable) {
  const good = passes.filter((pass) => pass.ok);
  const totals = good.map((pass) => pass.total);
  const ok = good.length >= Math.min(2, passes.length);
  const round = (value) => (value == null ? null : Math.round(value));
  return {
    url,
    ok,
    total: ok ? round(median(totals)) : null,
    mediaBytes: ok ? round(median(good.map((pass) => pass.mediaBytes))) : null,
    thirdPartyBytes: ok ? round(median(good.map((pass) => pass.thirdPartyBytes))) : null,
    requests: ok ? round(median(good.map((pass) => pass.requests))) : null,
    spread: ok ? spread(totals) : null,
    unstable,
    split: ok ? isSplit(totals) : false,
    passCount: passes.length,
    botWall: passes.find((pass) => pass.botWall)?.botWall ?? null,
    cutoffs: passes.map((pass) => pass.cutoff ?? "error"),
    error: ok
      ? null
      : passes.find((pass) => pass.error || !pass.ok)?.error ||
        "Page was under the minimum size; treated as a block page.",
    passes: passes.map((pass) => {
      const rest = { ...pass };
      delete rest.links;
      delete rest.documentHeaders;
      return rest;
    }),
    links: passes[0]?.links,
    documentHeaders: passes[0]?.documentHeaders || {},
  };
}
