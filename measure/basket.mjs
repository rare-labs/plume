import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { PLUMEBOT_TOKEN, SAMPLE } from "./protocol.mjs";

const ASSET = /\.(pdf|jpe?g|png|gif|svg|webp|zip|css|js|mjs|mp4|mp3|woff2?|ico|gz)$/i;
const PAGE_EXT = /\.(html?|php|jsp|aspx?|xhtml|cfm)$/i;
const HTML_TYPE = /^text\/html\b|^application\/xhtml\+xml\b/i;
const MAX_PROBES = 40;
const PROBE_MS = 15_000;

/** Same-origin navigation links, in page order. Fills the basket when the sitemap sample is short. */
export function pickLinks(origin, links, limit) {
  const seen = new Set();
  const picked = [];
  const originUrl = new URL(origin).origin;
  for (const link of links) {
    let url;
    try {
      url = new URL(link);
    } catch {
      continue;
    }
    if (url.origin !== originUrl) continue;
    if (url.pathname === "/" || seen.has(url.pathname)) continue;
    if (ASSET.test(url.pathname)) continue;
    seen.add(url.pathname);
    picked.push(url.href);
    if (picked.length >= limit) break;
  }
  return picked;
}

export function decodeXml(text) {
  return text
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

export function inflateSitemap(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) return gunzipSync(buffer);
  return buffer;
}

/** A sitemap index lists other sitemaps. A urlset lists pages. */
export function parseSitemapXml(xml) {
  const text = String(xml).replace(/^\uFEFF/, "");
  const locs = [...text.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((match) => decodeXml(match[1].trim()));
  return { kind: /<sitemapindex[\s>]/i.test(text) ? "index" : "urlset", locs };
}

export function sampleSeed(slug, when = new Date()) {
  const date = when instanceof Date ? when : new Date(when);
  if (Number.isNaN(date.getTime())) throw new Error("sample seed needs a date");
  return `${slug}:${date.toISOString().slice(0, 7)}`;
}

export function rankKey(seed, value) {
  return createHash("sha256").update(`${seed}\n${value}`).digest("hex");
}

/** First path segment, lowercased. `/news/a` and `/News/b` share a section. */
export function sectionOf(url) {
  let segment;
  try {
    segment = new URL(url).pathname.split("/").filter(Boolean)[0] ?? "";
  } catch {
    return "";
  }
  try {
    return decodeURIComponent(segment).toLowerCase();
  } catch {
    return segment.toLowerCase();
  }
}

function canonicalPage(raw, base) {
  let url;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  const params = [...url.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  url.search = "";
  for (const [key, value] of params) url.searchParams.append(key, value);
  return url;
}

/** A segment that starts with "." or looks like a host (`desjardins.com`) is not a page path. */
export function badPathSegment(segment) {
  let decoded;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return true;
  }
  if (!decoded || decoded === "." || decoded === "..") return true;
  if (decoded.startsWith(".")) return true;
  if (!decoded.includes(".") || PAGE_EXT.test(decoded)) return false;
  return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(decoded) && /\.[a-z]{2,24}$/i.test(decoded);
}

export function acceptablePage(url) {
  const parsed = canonicalPage(url);
  if (!parsed) return false;
  if (ASSET.test(parsed.pathname)) return false;
  return parsed.pathname
    .split("/")
    .filter(Boolean)
    .every((segment) => !badPathSegment(segment));
}

/**
 * One URL per section per round. Inside a section, and across sections, order is the seeded hash,
 * so the same site and month always produce the same basket.
 */
export function stratify(urls, seed, limit) {
  const groups = new Map();
  for (const url of urls) {
    const section = sectionOf(url);
    if (!section) continue;
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section).push(url);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => rankKey(seed, a).localeCompare(rankKey(seed, b)) || a.localeCompare(b));
  }
  const sections = [...groups.keys()].sort(
    (a, b) => rankKey(seed, `section\n${a}`).localeCompare(rankKey(seed, `section\n${b}`)) || a.localeCompare(b),
  );
  const picked = [];
  for (let round = 0; picked.length < limit; round += 1) {
    let grew = false;
    for (const section of sections) {
      const url = groups.get(section)[round];
      if (!url) continue;
      picked.push({ url, section, role: `section:${section}` });
      grew = true;
      if (picked.length >= limit) break;
    }
    if (!grew) break;
  }
  return picked;
}

/**
 * Reads sitemap files, following indexes. `fetchXml(url)` returns the XML text, or null when the
 * file is missing. Gzip bytes are inflated by the caller before they reach this function.
 */
export async function collectSitemapPages(startUrls, fetchXml, limits = SAMPLE) {
  const seen = new Set();
  const pages = [];
  const queue = startUrls.filter(Boolean).map((url) => ({ url, depth: 0 }));
  while (queue.length && seen.size < limits.maxSitemaps && pages.length < limits.maxCandidates) {
    const item = queue.shift();
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    let xml;
    try {
      xml = await fetchXml(item.url);
    } catch {
      continue;
    }
    if (!xml) continue;
    const parsed = parseSitemapXml(xml);
    if (parsed.kind === "index") {
      if (item.depth >= limits.maxDepth) continue;
      for (const loc of parsed.locs) {
        const child = canonicalPage(loc, item.url);
        if (!child || seen.has(child.href)) continue;
        queue.push({ url: child.href, depth: item.depth + 1 });
      }
      continue;
    }
    for (const loc of parsed.locs) {
      const page = canonicalPage(loc, item.url);
      if (!page) continue;
      pages.push(page.href);
      if (pages.length >= limits.maxCandidates) break;
    }
  }
  return pages;
}

async function probe(url, method, userAgent) {
  const response = await fetch(url, {
    method,
    redirect: "follow",
    signal: AbortSignal.timeout(PROBE_MS),
    headers: {
      "User-Agent": userAgent,
      Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    },
  });
  await response.body?.cancel().catch(() => {});
  return response;
}

function htmlType(response) {
  return HTML_TYPE.test(response.headers.get("content-type") || "");
}

/** HEAD as PlumeBot, then GET when HEAD is missing or not a clear answer. Final 200 HTML on this origin only. */
export async function confirmHtml(url, origin, userAgent = PLUMEBOT_TOKEN) {
  const siteOrigin = new URL(origin).origin;
  let response;
  try {
    response = await probe(url, "HEAD", userAgent);
  } catch {
    response = undefined;
  }
  const type = response?.headers.get("content-type") || "";
  const headUnclear =
    !response ||
    response.status === 405 ||
    response.status === 501 ||
    response.status >= 500 ||
    (response.status === 200 && !type);
  if (headUnclear) {
    try {
      response = await probe(url, "GET", userAgent);
    } catch {
      return null;
    }
  }
  if (!response || response.status !== 200 || !htmlType(response)) return null;
  const final = canonicalPage(response.url || url, origin);
  if (!final || final.origin !== siteOrigin || !acceptablePage(final.href)) return null;
  return final.href;
}

export async function fetchSitemap(url, userAgent) {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      headers: {
        ...(userAgent ? { "User-Agent": userAgent } : {}),
        Accept: "application/xml, text/xml, application/gzip, */*",
      },
    });
    if (!response.ok) return null;
    return inflateSitemap(Buffer.from(await response.arrayBuffer())).toString("utf8");
  } catch {
    return null;
  }
}

function pageCandidates(urls, origin, homepage) {
  const originUrl = new URL(origin).origin;
  const home = canonicalPage(homepage, origin);
  const seen = new Set();
  const out = [];
  for (const href of urls) {
    const url = canonicalPage(href, origin);
    if (!url || url.origin !== originUrl) continue;
    if (!acceptablePage(url.href)) continue;
    if (home && url.href === home.href) continue;
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    out.push(url.href);
  }
  return out;
}

/**
 * Navigation links in page order, skipping ones already chosen and ones robots.txt disallows.
 * @param {(url: string) => void} [onSkip]
 */
function fillFromNavigation(site, homeLinks, allowed, skipped, onSkip, already, need) {
  if (need <= 0) return [];
  const seen = new Set(already);
  const picked = [];
  const links = homeLinks || [];
  for (const link of pickLinks(site.origin, links, links.length || need)) {
    const href = canonicalPage(link, site.origin)?.href ?? link;
    if (!acceptablePage(href) || seen.has(href)) continue;
    if (!allowed(href)) {
      skipped.push(href);
      onSkip?.(href);
      continue;
    }
    seen.add(href);
    picked.push({ url: href, section: sectionOf(href), role: "nav", source: "nav" });
    if (picked.length >= need) break;
  }
  return picked;
}

/**
 * Homepage, then up to `extraPages` interior pages.
 * Sitemap URLs are sampled with `sampleSeed`. When that sample is short, navigation links fill the rest
 * in page order. Navigation is the whole basket when no sitemap URL is usable.
 * @param {(url: string) => void} [onSkip] called when robots.txt rejects a navigation candidate
 */
export async function buildBasket(site, homeLinks, allowed, skipped, extraPages, onSkip, options = {}) {
  const seed = options.seed ?? sampleSeed(site.slug, options.now ?? new Date());
  const fetchXml = options.fetchXml ?? ((url) => fetchSitemap(url, options.userAgent));
  const listed = options.sitemaps ?? [];
  const starts = listed.length ? listed : [new URL("/sitemap.xml", site.origin).href];
  const raw = await collectSitemapPages(starts, fetchXml, options.limits ?? SAMPLE);
  const candidates = pageCandidates(raw, site.origin, site.url);
  const usable = [];
  let disallowed = 0;
  for (const url of candidates) {
    if (!allowed(url)) {
      disallowed += 1;
      continue;
    }
    usable.push(url);
  }

  const confirm = options.confirm ?? ((url) => confirmHtml(url, site.origin, options.userAgent || PLUMEBOT_TOKEN));
  const ordered = usable.length ? stratify(usable, seed, usable.length) : [];
  const fromSitemap = [];
  const seenFinal = new Set();
  let probes = 0;
  for (const entry of ordered) {
    if (fromSitemap.length >= extraPages || probes >= MAX_PROBES) break;
    probes += 1;
    let verdict;
    try {
      verdict = await confirm(entry.url);
    } catch {
      verdict = null;
    }
    if (!verdict) continue;
    const href = typeof verdict === "string" ? (canonicalPage(verdict, site.origin)?.href ?? verdict) : entry.url;
    if (!acceptablePage(href) || seenFinal.has(href)) continue;
    const final = canonicalPage(href, site.origin);
    if (!final || final.origin !== new URL(site.origin).origin) continue;
    seenFinal.add(final.href);
    fromSitemap.push({ ...entry, url: final.href, source: "sitemap" });
  }
  const fromNav = fillFromNavigation(
    site,
    homeLinks,
    allowed,
    skipped,
    onSkip,
    [...seenFinal],
    extraPages - fromSitemap.length,
  );
  const picked = [...fromSitemap, ...fromNav];
  const source = fromSitemap.length && fromNav.length ? "mixed" : fromSitemap.length ? "sitemap" : "navigation";

  const basket = [
    { url: site.url, role: "homepage", section: null, seed, source: "homepage" },
    ...picked.map((entry) => ({ ...entry, seed })),
  ];
  return { basket, seed, source, disallowed };
}
