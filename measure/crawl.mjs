import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { measureUrl } from "./pass.mjs";
import { CHROME_FLAGS, DEFAULT_UA, PROTOCOL, SNAPSHOT, UA_MODES, region, userAgentFor } from "./protocol.mjs";
import { fetchRobots, isAllowed } from "./robots.mjs";

const arg = (name) => process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const flag = (name) => process.argv.includes(`--${name}`);

const sites = JSON.parse(readFileSync(new URL("../data/sites.json", import.meta.url), "utf8"));
const only = arg("site")?.split(",");
const extraPages = Number(arg("extra") ?? 4);
const profileArg = arg("profile") ?? "both";
const profiles = profileArg === "both" ? ["desktop", "mobile"] : [profileArg];
const passes = arg("passes") ? Number(arg("passes")) : undefined;
const ua = arg("ua") ?? DEFAULT_UA;
const concurrency = Number(arg("concurrency") ?? 1);
const reuseBasket = flag("reuse-basket");
const outPath = new URL(arg("out") ?? "../data/raw/crawl-plv1.json", import.meta.url);

if (!profiles.every((profile) => profile === "desktop" || profile === "mobile"))
  throw new Error(`--profile must be desktop, mobile or both`);
if (!UA_MODES.includes(ua)) throw new Error(`--ua must be one of ${UA_MODES.join(", ")}`);

const selected = only ? sites.filter((site) => only.includes(site.slug)) : sites;

function chromePath() {
  return process.env.CHROME_PATH || "/usr/bin/google-chrome";
}

function looksLikeCdn(headers) {
  const blob = JSON.stringify(headers).toLowerCase();
  return /cloudflare|cloudfront|akamai|fastly|x-amz-cf-id|cf-ray|x-akamai|azureedge|vercel|netlify/.test(blob);
}

async function sitemapUrls(origin, limit) {
  try {
    const response = await fetch(new URL("/sitemap.xml", origin), { redirect: "follow" });
    if (!response.ok) return [];
    const xml = await response.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    return locs
      .filter((loc) => {
        try {
          return new URL(loc).origin === new URL(origin).origin && !/\.(pdf|jpg|png|zip)$/i.test(loc);
        } catch {
          return false;
        }
      })
      .slice(0, limit);
  } catch {
    return [];
  }
}

function pickLinks(origin, links, limit) {
  const seen = new Set();
  const picked = [];
  for (const link of links) {
    let url;
    try {
      url = new URL(link);
    } catch {
      continue;
    }
    if (url.origin !== new URL(origin).origin) continue;
    if (url.pathname === "/" || seen.has(url.pathname)) continue;
    if (/\.(pdf|jpg|png|svg|zip|css|js)$/i.test(url.pathname)) continue;
    seen.add(url.pathname);
    picked.push(url.href);
    if (picked.length >= limit) break;
  }
  return picked;
}

async function buildBasket(site, homeLinks, allowed, skipped) {
  const inner = [
    ...pickLinks(site.origin, homeLinks || [], extraPages),
    ...(await sitemapUrls(site.origin, extraPages)),
  ];
  const basket = [{ url: site.url, role: "homepage" }];
  const seen = new Set([new URL(site.url).pathname]);
  for (const candidate of inner) {
    const path = new URL(candidate).pathname;
    if (seen.has(path)) continue;
    seen.add(path);
    if (!allowed(candidate)) {
      skipped.push(candidate);
      log(site, `robots.txt disallows ${candidate}, skipped`);
      continue;
    }
    basket.push({ url: candidate, role: "interior" });
    if (basket.length > extraPages) break;
  }
  return basket;
}

function log(site, message) {
  console.log(`[${site.slug}] ${message}`);
}

function describe(measured) {
  if (!measured.ok) return `FAIL ${measured.error}`;
  const unstable = measured.unstable ? " unstable" : "";
  return `${measured.total} B, spread ${(measured.spread ?? 0).toFixed(3)}, ${measured.passCount} passes, ${measured.cutoffs.join("/")}${unstable}`;
}

function readPrevious() {
  try {
    return JSON.parse(readFileSync(outPath, "utf8"));
  } catch {
    return { sites: [] };
  }
}
const previous = readPrevious();
const previousBySlug = new Map((previous.sites || []).map((site) => [site.slug, site]));

mkdirSync(new URL("../data/raw", import.meta.url), { recursive: true });
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: CHROME_FLAGS });
const chromeVersion = await browser.version();
const startedAt = new Date().toISOString();
const done = new Map(only ? [...previousBySlug].filter(([slug]) => !only.includes(slug)) : []);

function save() {
  const ordered = sites.map((site) => done.get(site.slug)).filter(Boolean);
  const output = {
    protocol: PROTOCOL,
    constants: SNAPSHOT,
    region: region(),
    chromeVersion,
    ua,
    profiles,
    startedAt,
    savedAt: new Date().toISOString(),
    sites: ordered,
  };
  writeFileSync(outPath, JSON.stringify(output, null, 2));
}

async function crawlSite(site) {
  const botAgent = userAgentFor("desktop", "plumebot", chromeVersion);
  const robots = ua === "plumebot" ? await fetchRobots(site.origin, botAgent) : null;
  if (robots) log(site, `robots.txt ${robots.status}`);
  const allowed = (url) => !robots || isAllowed(robots.groups, botAgent, url);
  const skipped = [];
  const reused = reuseBasket ? previousBySlug.get(site.slug)?.basket : null;
  const options = { ua, siteUrl: site.url, passes };

  let home = null;
  let basket = reused;
  if (!basket) {
    if (!allowed(site.url)) {
      log(site, `robots.txt disallows the homepage ${site.url}, site skipped`);
      done.set(site.slug, {
        ...site,
        hosting: "unknown",
        cdn: false,
        robots: robots?.status,
        basket: [],
        skipped: [site.url],
        pages: [],
      });
      save();
      return;
    }
    home = await measureUrl(browser, site.url, { ...options, profile: "desktop", wantLinks: true });
    log(site, `home desktop ${describe(home)}`);
    if (home.botWall) {
      log(site, `bot protection (${home.botWall}) answered PlumeBot with a challenge page; site not measured`);
      delete home.links;
      done.set(site.slug, {
        ...site,
        hosting: "unknown",
        cdn: false,
        robots: robots?.status,
        blockedBy: home.botWall,
        basket: [{ url: site.url, role: "homepage" }],
        skipped,
        pages: [{ url: site.url, role: "homepage", profiles: { desktop: home } }],
      });
      save();
      return;
    }
    basket = await buildBasket(site, home.links, allowed, skipped);
  }
  const pages = [];
  for (const entry of basket) {
    if (!allowed(entry.url)) {
      skipped.push(entry.url);
      log(site, `robots.txt disallows ${entry.url}, skipped`);
      continue;
    }
    const page = { url: entry.url, role: entry.role, profiles: {} };
    for (const profile of profiles) {
      if (profile === "desktop" && entry.role === "homepage" && home) {
        page.profiles.desktop = home;
        continue;
      }
      const measured = await measureUrl(browser, entry.url, { ...options, profile });
      log(site, `${entry.role} ${profile} ${describe(measured)} ${entry.url}`);
      page.profiles[profile] = measured;
    }
    for (const measured of Object.values(page.profiles)) delete measured.links;
    pages.push(page);
  }
  const homeHeaders = (home ?? pages.find((page) => page.role === "homepage")?.profiles.desktop)?.documentHeaders || {};
  const cdn = looksLikeCdn(homeHeaders);
  const hosting = site.confirmedQuebec && !cdn ? "quebec" : cdn ? "cdn" : "unknown";
  done.set(site.slug, { ...site, hosting, cdn, robots: robots?.status, basket, skipped, pages });
  save();
}

const queue = [...selected];
await Promise.all(
  Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (queue.length) {
      const site = queue.shift();
      try {
        await crawlSite(site);
      } catch (error) {
        log(site, `crashed: ${error.stack || error}`);
      }
    }
  }),
);

save();
await browser.close();
console.log(`\ncrawled ${done.size} sites with ${PROTOCOL} (${profiles.join(" + ")}, ua ${ua})`);
