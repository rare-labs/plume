import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import test from "node:test";
import {
  buildBasket,
  collectSitemapPages,
  inflateSitemap,
  parseSitemapXml,
  rankKey,
  sampleSeed,
  sectionOf,
  stratify,
} from "../measure/basket.mjs";
import { sitemapDirectives } from "../measure/robots.mjs";
import { rowsFromCrawl } from "../measure/record-run.mjs";

const site = { slug: "example", url: "https://example.ca/", origin: "https://example.ca" };
const when = "2026-12-02T08:00:00.000Z";

const newsXml = `<?xml version="1.0"?>
<urlset>
  <url><loc>https://example.ca/news/one</loc></url>
  <url><loc>https://example.ca/news/two</loc></url>
  <url><loc>https://example.ca/sports/one</loc></url>
  <url><loc>https://example.ca/</loc></url>
  <url><loc>https://example.ca/private/secret</loc></url>
  <url><loc>https://other.test/news/no</loc></url>
  <url><loc>https://example.ca/files/a.pdf</loc></url>
  <url><loc>https://example.ca/about/team?x=1&amp;y=2</loc></url>
</urlset>`;

const moreXml = `<urlset><url><loc>https://example.ca/culture/show</loc></url></urlset>`;

const indexXml = `<?xml version="1.0"?>
<sitemapindex>
  <sitemap><loc>https://example.ca/news.xml</loc></sitemap>
  <sitemap><loc>https://example.ca/more.xml.gz</loc></sitemap>
</sitemapindex>`;

function files() {
  return new Map([
    ["https://example.ca/index.xml", indexXml],
    ["https://example.ca/news.xml", newsXml],
    ["https://example.ca/more.xml.gz", gzipSync(moreXml)],
  ]);
}

function fetchXml(store, seen) {
  return async (url) => {
    seen.push(url);
    const body = store.get(url);
    if (body == null) return null;
    return inflateSitemap(body).toString("utf8");
  };
}

const allow = (url) => !new URL(url).pathname.startsWith("/private");

test("robots.txt Sitemap lines are read, and comments are not", () => {
  const text =
    "# Sitemap: https://no.test/hidden.xml\nUser-agent: *\nDisallow: /\nSitemap: https://example.ca/index.xml\n";
  assert.deepEqual(sitemapDirectives(text), ["https://example.ca/index.xml"]);
});

test("a sitemap index follows a gzip child and the sample skips disallowed, off-site and file URLs", async () => {
  const seen = [];
  const skipped = [];
  const sample = await buildBasket(site, [], allow, skipped, 4, null, {
    now: when,
    sitemaps: ["https://example.ca/index.xml"],
    fetchXml: fetchXml(files(), seen),
    confirm: async () => true,
  });
  assert.equal(sample.seed, "example:2026-12");
  assert.equal(sample.source, "sitemap");
  assert.equal(sample.disallowed, 1);
  assert.deepEqual(skipped, []);
  assert.ok(seen.includes("https://example.ca/more.xml.gz"));
  assert.ok(!seen.includes("https://example.ca/sitemap.xml"));
  const interior = sample.basket.filter((entry) => entry.role !== "homepage");
  assert.equal(interior.length, 4);
  assert.deepEqual(interior.map((entry) => entry.section).sort(), ["about", "culture", "news", "sports"]);
  assert.ok(interior.every((entry) => entry.role === `section:${entry.section}` && entry.seed === sample.seed));
  assert.equal(sample.basket[0].url, site.url);
  assert.ok(
    !interior.some(
      (entry) => entry.url.includes("private") || entry.url.includes("other.test") || entry.url.endsWith(".pdf"),
    ),
  );
  assert.ok(interior.some((entry) => entry.url === "https://example.ca/about/team?x=1&y=2"));
  const again = await buildBasket(site, [], allow, [], 4, null, {
    now: "2026-12-31T08:00:00.000Z",
    sitemaps: ["https://example.ca/index.xml"],
    fetchXml: fetchXml(files(), []),
    confirm: async () => true,
  });
  assert.deepEqual(again.basket, sample.basket);
  assert.equal(sampleSeed(site.slug, "2027-01-01T08:00:00.000Z"), "example:2027-01");
});

test("the first URL in a section is the one with the smaller seeded hash", () => {
  const seed = "example:2026-12";
  const urls = ["https://example.ca/news/one", "https://example.ca/news/two", "https://example.ca/sports/one"];
  const picked = stratify(urls, seed, 2);
  const news = ["https://example.ca/news/one", "https://example.ca/news/two"].sort(
    (a, b) => rankKey(seed, a).localeCompare(rankKey(seed, b)) || a.localeCompare(b),
  );
  assert.equal(picked.find((entry) => entry.section === "news").url, news[0]);
  assert.equal(sectionOf("https://example.ca/News/two"), "news");
  assert.deepEqual(stratify(urls, seed, 2), picked);
});

test("a dot-segment sitemap entry is dropped, and a failed check takes the next seeded URL", async () => {
  const xml = `<urlset>
    <url><loc>https://example.ca/.desjardins.com</loc></url>
    <url><loc>https://example.ca/news/desjardins.com</loc></url>
    <url><loc>https://example.ca/news/one</loc></url>
    <url><loc>https://example.ca/news/two/</loc></url>
    <url><loc>https://EXAMPLE.ca/news/two</loc></url>
  </urlset>`;
  const seed = "example:2026-12";
  const ranked = ["https://example.ca/news/one", "https://example.ca/news/two"].sort(
    (a, b) => rankKey(seed, a).localeCompare(rankKey(seed, b)) || a.localeCompare(b),
  );
  const probed = [];
  const sample = await buildBasket(site, [], allow, [], 1, null, {
    now: when,
    sitemaps: ["https://example.ca/only.xml"],
    fetchXml: async () => xml,
    confirm: async (url) => {
      probed.push(url);
      return url === ranked[1];
    },
  });
  assert.deepEqual(probed, ranked);
  assert.equal(sample.basket[1].url, ranked[1]);
  assert.ok(sample.basket.every((entry) => !entry.url.includes("desjardins")));
});

test("a short sitemap is filled from navigation links, in page order, without duplicates", async () => {
  const xml = "<urlset><url><loc>https://example.ca/news/one</loc></url></urlset>";
  const links = [
    "https://example.ca/b",
    "https://example.ca/news/one",
    "https://example.ca/private/x",
    "https://other.test/no",
    "https://example.ca/c",
    "https://example.ca/a",
  ];
  const options = {
    now: when,
    sitemaps: ["https://example.ca/only.xml"],
    fetchXml: async (url) => (url.endsWith("/only.xml") ? xml : null),
    confirm: async () => true,
  };
  const skipped = [];
  const sample = await buildBasket(site, links, allow, skipped, 4, null, options);
  assert.equal(sample.source, "mixed");
  assert.deepEqual(
    sample.basket.map((entry) => [entry.source, entry.url]),
    [
      ["homepage", site.url],
      ["sitemap", "https://example.ca/news/one"],
      ["nav", "https://example.ca/b"],
      ["nav", "https://example.ca/c"],
      ["nav", "https://example.ca/a"],
    ],
  );
  assert.deepEqual(skipped, ["https://example.ca/private/x"]);
  const again = await buildBasket(site, links, allow, [], 4, null, options);
  assert.deepEqual(again.basket, sample.basket);
});

test("no sitemap falls back to navigation links, in page order", async () => {
  const skipped = [];
  const skippedUrls = [];
  const sample = await buildBasket(
    site,
    [
      "https://example.ca/a",
      "https://other.test/no",
      "https://example.ca/private/x",
      "https://example.ca/b",
      "https://example.ca/a.pdf",
    ],
    allow,
    skipped,
    4,
    (url) => skippedUrls.push(url),
    { now: when, sitemaps: [], fetchXml: async () => null, confirm: async () => true },
  );
  assert.equal(sample.source, "navigation");
  assert.deepEqual(
    sample.basket.map((entry) => entry.url),
    [site.url, "https://example.ca/a", "https://example.ca/b"],
  );
  assert.deepEqual(
    sample.basket.slice(1).map((entry) => entry.role),
    ["nav", "nav"],
  );
  assert.deepEqual(skipped, ["https://example.ca/private/x"]);
  assert.deepEqual(skippedUrls, ["https://example.ca/private/x"]);
});

test("an index that points at itself is read once", async () => {
  const index = `<sitemapindex><sitemap><loc>https://example.ca/loop.xml</loc></sitemap><sitemap><loc>https://example.ca/pages.xml</loc></sitemap></sitemapindex>`;
  const pages = `<urlset><url><loc>https://example.ca/news/only</loc></url></urlset>`;
  let reads = 0;
  const found = await collectSitemapPages(["https://example.ca/loop.xml"], async (url) => {
    reads += 1;
    if (url.endsWith("/loop.xml")) return index;
    if (url.endsWith("/pages.xml")) return pages;
    return null;
  });
  assert.deepEqual(found, ["https://example.ca/news/only"]);
  assert.equal(reads, 2);
});

test("gzip bytes inflate back to the sitemap XML", () => {
  const xml = inflateSitemap(gzipSync(moreXml)).toString("utf8");
  assert.equal(parseSitemapXml(xml).kind, "urlset");
  assert.deepEqual(parseSitemapXml(xml).locs, ["https://example.ca/culture/show"]);
  assert.equal(parseSitemapXml(indexXml).kind, "index");
});

test("the sampled role and URL are what the history writer inserts", async () => {
  const sample = await buildBasket(site, [], allow, [], 1, null, {
    now: when,
    sitemaps: ["https://example.ca/index.xml"],
    fetchXml: fetchXml(files(), []),
    confirm: async () => true,
  });
  const interior = sample.basket.find((entry) => entry.role !== "homepage");
  const { pages } = rowsFromCrawl({
    protocol: "PLv1",
    startedAt: when,
    savedAt: when,
    sites: [
      {
        slug: site.slug,
        sample: { seed: sample.seed, source: sample.source },
        pages: [
          {
            url: interior.url,
            role: interior.role,
            profiles: {
              desktop: { passes: [{ ok: true, total: 20000, requests: 8, durationMs: 400, cutoff: "quiet" }] },
            },
          },
        ],
      },
    ],
  });
  assert.equal(pages[0].url, interior.url);
  assert.equal(pages[0].role, interior.role);
  assert.match(pages[0].role, /^section:/);
  assert.equal(sample.seed, `${site.slug}:2026-12`);
});
