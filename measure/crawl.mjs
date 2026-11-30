import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";

const sites = JSON.parse(readFileSync(new URL("../data/sites.json", import.meta.url), "utf8"));
const only = process.argv.find((arg) => arg.startsWith("--site="))?.slice(7);
const extraPages = Number(process.argv.find((arg) => arg.startsWith("--extra="))?.slice(8) ?? 4);
const selected = only ? sites.filter((site) => site.slug === only) : sites;

function chromePath() {
  return process.env.CHROME_PATH || "/usr/bin/google-chrome";
}

function looksLikeCdn(headers) {
  const blob = JSON.stringify(headers).toLowerCase();
  return /cloudflare|cloudfront|akamai|fastly|x-amz-cf-id|cf-ray|x-akamai|azureedge|vercel|netlify/.test(blob);
}

async function measureUrl(browser, url) {
  const page = await browser.newPage();
  const client = await page.createCDPSession();
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  const sizes = new Map();
  let documentHeaders = null;
  client.on("Network.loadingFinished", (event) => {
    sizes.set(event.requestId, event.encodedDataLength || 0);
  });
  client.on("Network.responseReceived", (event) => {
    if (!documentHeaders && event.type === "Document") documentHeaders = event.response.headers || {};
  });
  try {
    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    );
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
    await page.waitForNetworkIdle({ idleTime: 1200, timeout: 15000 }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const links = await page
      .evaluate(() => {
        const root = document.querySelector("header, nav") || document.body;
        return [...root.querySelectorAll("a[href]")].map((anchor) => anchor.href);
      })
      .catch(() => []);
    const bytes = [...sizes.values()].reduce((sum, value) => sum + value, 0);
    await page.close();
    const blocked = bytes < 8000;
    return {
      url,
      ok: !blocked,
      bytes,
      links,
      headers: documentHeaders || {},
      error: blocked ? "Response was only a few kilobytes, so it was not treated as the page." : null,
    };
  } catch (error) {
    await page.close().catch(() => {});
    return { url, ok: false, bytes: 0, links: [], headers: {}, error: String(error.message || error) };
  }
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

mkdirSync(new URL("../data/raw", import.meta.url), { recursive: true });
const browser = await puppeteer.launch({
  executablePath: chromePath(),
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const previousPath = new URL("../data/raw/crawl.json", import.meta.url);
let results = [];
try {
  const previous = JSON.parse(readFileSync(previousPath, "utf8"));
  if (only) results = previous.filter((site) => site.slug !== only);
} catch {
  results = [];
}
for (const site of selected) {
  console.log(`\n${site.slug}`);
  const home = await measureUrl(browser, site.url);
  console.log(`  home ${home.ok ? home.bytes : "FAIL"} ${home.error || ""}`);
  const inner = [
    ...pickLinks(site.origin, home.links, extraPages),
    ...(await sitemapUrls(site.origin, extraPages)),
  ];
  const unique = [];
  const seen = new Set([new URL(site.url).pathname]);
  for (const candidate of inner) {
    const path = new URL(candidate).pathname;
    if (seen.has(path)) continue;
    seen.add(path);
    unique.push(candidate);
    if (unique.length >= extraPages) break;
  }
  const pages = [{ role: "homepage", ...home }];
  for (const url of unique) {
    const measured = await measureUrl(browser, url);
    console.log(`  page ${measured.ok ? measured.bytes : "FAIL"} ${url}`);
    pages.push({ role: "interior", ...measured });
  }
  const cdn = looksLikeCdn(home.headers);
  const hosting = site.confirmedQuebec && !cdn ? "quebec" : cdn ? "cdn" : "unknown";
  results.push({ ...site, hosting, cdn, pages });
  writeFileSync(new URL("../data/raw/crawl.json", import.meta.url), JSON.stringify(results, null, 2));
}

await browser.close();
console.log(`\ncrawled ${results.length} sites`);
