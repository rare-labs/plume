import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import puppeteer from "puppeteer-core";
import lighthouse from "lighthouse-audits";
import { buildBasket } from "./basket.mjs";
import { AVOIDABLE_AUDITS, LIGHTHOUSE_VERSION, lighthouseSettings, pageFromLighthouse } from "./avoidable.mjs";
import { classifyBotWall } from "./pass.mjs";
import { CHROME_FLAGS, PROFILES, RANK_PROFILE, userAgentFor } from "./protocol.mjs";
import { fetchRobots, isAllowed } from "./robots.mjs";

const arg = (name) => process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const force = process.argv.includes("--force");
const only = arg("site")?.split(",").filter(Boolean);
const extraPages = Number(arg("extra") ?? 4);
const outPath = new URL("../data/raw/lighthouse-plv1.json", import.meta.url);

const sites = JSON.parse(readFileSync(new URL("../data/sites.json", import.meta.url), "utf8"));
const selected = only ? sites.filter((site) => only.includes(site.slug)) : sites;

function chromePath() {
  return process.env.CHROME_PATH || "/usr/bin/google-chrome";
}

function readPrevious() {
  try {
    return JSON.parse(readFileSync(outPath, "utf8"));
  } catch {
    return { sites: [] };
  }
}

const previous = readPrevious();
const done = new Map((previous.sites ?? []).map((site) => [site.slug, site]));

function log(site, message) {
  console.log(`[${site.slug}] ${message}`);
}

function save(meta) {
  const ordered = sites.map((site) => done.get(site.slug)).filter(Boolean);
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        lighthouse: LIGHTHOUSE_VERSION,
        protocol: "PLv1",
        profile: RANK_PROFILE,
        ua: "plumebot",
        audits: AVOIDABLE_AUDITS,
        ...meta,
        savedAt: new Date().toISOString(),
        sites: ordered,
      },
      null,
      2,
    ),
  );
}

async function readPage(page) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 750));
      return await page.evaluate(() => ({
        html: document.documentElement.outerHTML.slice(0, 200_000),
        linkCount: document.querySelectorAll("a[href]").length,
        textLength: (document.body?.innerText || "").trim().length,
        links: [...(document.querySelector("header, nav") || document.body).querySelectorAll("a[href]")].map(
          (anchor) => anchor.href,
        ),
      }));
    } catch (error) {
      lastError = error;
      if (
        !/Execution context was destroyed|Cannot find context|detached Frame/i.test(String(error?.message || error))
      ) {
        throw error;
      }
    }
  }
  throw lastError;
}

async function discover(browser, site, ua) {
  const robots = await fetchRobots(site.origin, ua);
  log(site, `robots.txt ${robots.status}`);
  const allowed = (url) => isAllowed(robots.groups, ua, url);
  const skipped = [];
  if (!allowed(site.url)) {
    log(site, `robots.txt disallows the homepage, site skipped`);
    return { robots: robots.status, skipped: [site.url], basket: [], pages: [], blockedBy: null };
  }
  const page = await browser.newPage();
  try {
    await page.setUserAgent(ua);
    await page.setViewport({
      width: PROFILES.desktop.width,
      height: PROFILES.desktop.height,
      deviceScaleFactor: PROFILES.desktop.deviceScaleFactor,
    });
    const response = await page.goto(site.url, { waitUntil: "load", timeout: 30_000 });
    const headers = response?.headers() ?? {};
    const shape = await readPage(page);
    const blockedBy = classifyBotWall({ ...shape, headers });
    if (blockedBy) {
      log(site, `bot protection (${blockedBy}) answered PlumeBot with a challenge page; site not measured`);
      return { robots: robots.status, skipped, basket: [{ url: site.url, role: "homepage" }], pages: [], blockedBy };
    }
    const sample = await buildBasket(
      site,
      shape.links,
      allowed,
      skipped,
      extraPages,
      (url) => log(site, `robots.txt disallows ${url}, skipped`),
      { now: startedAt, sitemaps: robots.sitemaps, userAgent: ua },
    );
    log(site, `basket ${sample.source} ${sample.seed} (${sample.basket.length} pages)`);
    return {
      robots: robots.status,
      skipped,
      basket: sample.basket,
      sample: { seed: sample.seed, source: sample.source, disallowed: sample.disallowed },
      pages: [],
      blockedBy: null,
    };
  } finally {
    await page.close();
  }
}

async function measurePage(port, entry, ua) {
  const config = { extends: "lighthouse:default", settings: lighthouseSettings(ua) };
  const result = await lighthouse(entry.url, { port, logLevel: "error", output: "json" }, config);
  const extracted = pageFromLighthouse(result?.lhr);
  return { url: entry.url, role: entry.role, seed: entry.seed ?? null, ...extracted };
}

mkdirSync(new URL("../data/raw", import.meta.url), { recursive: true });
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: CHROME_FLAGS });
const chromeVersion = await browser.version();
const ua = userAgentFor(RANK_PROFILE, "plumebot", chromeVersion);
const port = Number(new URL(browser.wsEndpoint()).port);
const startedAt = previous.startedAt || new Date().toISOString();
const meta = { chromeVersion, userAgent: ua, startedAt };

try {
  for (const site of selected) {
    const prior = done.get(site.slug);
    const finished =
      prior &&
      (prior.blockedBy ||
        (prior.basket?.length && prior.pages?.length === prior.basket.length && !prior.error) ||
        (!prior.basket?.length && prior.skipped?.length));
    if (!force && finished) {
      log(site, "already measured, skipping");
      continue;
    }
    try {
      const discovered = await discover(browser, site, ua);
      const record = { slug: site.slug, ...discovered, pages: [] };
      done.set(site.slug, record);
      save(meta);
      if (discovered.blockedBy || !discovered.basket.length) continue;
      for (const entry of discovered.basket) {
        try {
          const measured = await measurePage(port, entry, ua);
          record.pages.push(measured);
          log(
            site,
            `${entry.role} ${measured.ok ? `${measured.wastedBytes} wasted / ${measured.totalBytes} B` : `FAIL ${measured.error}`} ${entry.url}`,
          );
        } catch (error) {
          record.pages.push({
            url: entry.url,
            role: entry.role,
            ok: false,
            wastedBytes: null,
            totalBytes: null,
            byAudit: {},
            error: String(error?.message || error),
          });
          log(site, `FAIL ${entry.url} ${error?.message || error}`);
        }
        save(meta);
      }
    } catch (error) {
      log(site, `crashed: ${error.stack || error}`);
      done.set(site.slug, {
        slug: site.slug,
        robots: null,
        skipped: [],
        basket: [],
        pages: [],
        blockedBy: null,
        error: String(error?.message || error),
      });
      save(meta);
    }
  }
} finally {
  save(meta);
  await browser.close();
}

console.log(`\nlighthouse ${LIGHTHOUSE_VERSION} on ${done.size} sites (${RANK_PROFILE}, plumebot)`);
