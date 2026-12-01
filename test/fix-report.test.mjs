import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sigfigs } from "../measure/avoidable.mjs";
import {
  DEFAULT_GROK_MODEL,
  FIX_AUDITS,
  GROK_CHAT_URL,
  MEASURE_PASSES,
  buildFixReport,
  combinePassAudits,
  findingsFromAudit,
  grokModel,
  normalizeResourceUrl,
  renderFixReport,
  withGrokNarrative,
} from "../measure/fix-report.mjs";

const pageUrl = "https://ici.radio-canada.ca/";

function item(url, wastedBytes, extra = {}) {
  return { url, wastedBytes, totalBytes: wastedBytes * 2, ...extra };
}

function audits() {
  return {
    "unused-javascript": {
      details: {
        items: [
          item("https://ici.radio-canada.ca/app.js", 400_000, {
            subItems: { items: [{ source: "vendor.js", wastedBytes: 900_000 }] },
          }),
          item("https://ici.radio-canada.ca/tiny.js", 100),
        ],
      },
    },
    "unused-css-rules": { details: { items: [item("https://ici.radio-canada.ca/app.css", 80_000)] } },
    "modern-image-formats": {
      details: { items: [item("https://images.radio-canada.ca/hero.jpg", 250_000)] },
    },
    "uses-long-cache-ttl": {
      details: { items: [item("https://ici.radio-canada.ca/app.js", 500_000)] },
    },
    "total-byte-weight": {
      numericValue: 2_000_000,
      details: {
        items: [
          { url: "https://ici.radio-canada.ca/app.js", totalBytes: 900_000 },
          { url: "https://images.radio-canada.ca/hero.jpg", totalBytes: 600_000 },
          { url: "https://ici.radio-canada.ca/app.css", totalBytes: 100_000 },
        ],
      },
    },
  };
}

const published = { bytesMedian: 6_931_441, bytesHome: 13_203_338, rank: 1000, hosting: "unknown" };

describe("fix report", () => {
  it("ranks first-visit waste and leaves caching and sub-items out of that list", () => {
    const report = buildFixReport({
      slug: "radio-canada",
      name: "Radio-Canada (ICI)",
      pageUrl,
      audits: audits(),
      published,
    });
    assert.deepEqual(
      report.fixes.map((entry) => [entry.kind, entry.bytes.value]),
      [
        ["unused-js", 400_000],
        ["image-format", 250_000],
        ["unused-css", 80_000],
        ["unused-js", 100],
      ],
    );
    assert.equal(report.caching.length, 1);
    assert.equal(report.caching[0].bytes.status, "modelled");
    assert.match(report.caching[0].bytes.source, /not bytes missing from this first visit/);
    assert.equal(report.impact.basisBytes.value, 400_000 + 250_000 + 80_000 + 100);
    assert.equal(report.narrative, null);
    assert.equal(report.generatedBy, "deterministic");
  });

  it("gives every ranked byte an evidence object and an attributional impact", () => {
    const report = buildFixReport({
      slug: "radio-canada",
      name: "Radio-Canada (ICI)",
      pageUrl,
      audits: audits(),
      published,
    });
    for (const entry of [...report.fixes, ...report.caching, ...report.largest]) {
      const evidence = entry.bytes ?? entry.totalBytes;
      assert.equal(typeof evidence.value, "number");
      assert.ok(["measured", "modelled", "assumed"].includes(evidence.status));
      assert.equal(typeof evidence.source, "string");
      assert.ok(evidence.source.length > 0);
    }
    assert.equal(report.impact.yearlyKwh.status, "modelled");
    assert.equal(report.impact.yearlyTonnes.status, "modelled");
    assert.match(report.impact.yearlyKwh.source, /attributional/i);
    assert.match(report.impact.yearlyKwh.source, /Mytton, Lundén and Malmodin, 2024/);
    assert.match(report.impact.yearlyKwh.source, /not a claim/);
    assert.ok(report.impact.yearlyTonnes.value > 0);
    assert.equal(report.agreement.reliable, false);
    const text = renderFixReport(report);
    assert.match(text, /First visit, ranked by wasted bytes/);
    assert.match(text, /Ranked line sum:/);
    assert.match(text, /Deduped basis:/);
    assert.match(text, /Not a savings claim/);
    assert.match(text, /hero\.jpg/);
    const kwh = sigfigs(report.impact.yearlyKwh.value, 2).toLocaleString("en-CA");
    const tonnes = sigfigs(report.impact.yearlyTonnes.value, 2).toLocaleString("en-CA");
    assert.match(text, new RegExp(kwh.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(text, new RegExp(`${tonnes.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} t`));
    assert.notEqual(String(report.impact.yearlyKwh.value), kwh.replace(/,/g, ""));
    assert.equal(text.includes(String(report.impact.yearlyKwh.value)), false);
    assert.equal(text.includes(String(report.impact.yearlyTonnes.value)), false);
  });

  it("caps the impact basis at the page total when overlapping audits exceed it", () => {
    const over = audits();
    over["unused-javascript"].details.items[0].wastedBytes = 3_000_000;
    const report = buildFixReport({ slug: "radio-canada", pageUrl, audits: over, published });
    assert.equal(report.impact.basisBytes.value, 2_000_000);
    assert.ok(report.overlap.lineItemSum > 2_000_000);
  });

  it("does not treat a non-Grok model name as a target", () => {
    assert.equal(grokModel({}), DEFAULT_GROK_MODEL);
    assert.equal(grokModel({ PLUME_FIX_MODEL: "grok-4-fast" }), "grok-4-fast");
    assert.throws(() => grokModel({ PLUME_FIX_MODEL: "claude-opus" }), /Grok/);
  });

  it("leaves the report unchanged when the Grok step is off, and calls Grok only when asked", async () => {
    const report = buildFixReport({ slug: "radio-canada", pageUrl, audits: audits(), published });
    let called = false;
    const skipped = await withGrokNarrative(report, {
      env: {},
      fetchImpl: () => {
        called = true;
        throw new Error("should not be called");
      },
    });
    assert.equal(called, false);
    assert.equal(skipped, report);

    let body;
    let url;
    const finished = await withGrokNarrative(report, {
      env: { PLUME_FIX_LLM: "1", XAI_API_KEY: "test-key", PLUME_FIX_MODEL: "grok-4" },
      fetchImpl: async (target, init) => {
        url = target;
        body = JSON.parse(init.body);
        assert.equal(init.headers.authorization, "Bearer test-key");
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: "  The unused script is the largest item.  " } }] }),
        };
      },
    });
    assert.equal(url, GROK_CHAT_URL);
    assert.equal(body.model, "grok-4");
    assert.equal(body.temperature, 0);
    assert.match(body.messages[0].content, /Do not say that removing the bytes saves/);
    assert.equal(finished.narrative, "The unused script is the largest item.");
    assert.equal(finished.generatedBy, "deterministic+grok");
    assert.deepEqual(finished.fixes, report.fixes);
    assert.deepEqual(finished.impact, report.impact);
  });

  it("names a response that two audits both count", () => {
    const report = buildFixReport({
      slug: "radio-canada",
      pageUrl,
      audits: {
        "modern-image-formats": { details: { items: [item("https://images.radio-canada.ca/hero.jpg", 250_000)] } },
        "uses-optimized-images": { details: { items: [item("https://images.radio-canada.ca/hero.jpg", 6_000)] } },
        "total-byte-weight": { numericValue: 2_000_000, details: { items: [] } },
      },
      published,
    });
    assert.deepEqual(report.overlap.repeatedUrls, ["https://images.radio-canada.ca/hero.jpg"]);
    assert.equal(report.overlap.lineItemSum, 256_000);
    assert.equal(report.overlap.dedupedBytes, 250_000);
    assert.equal(report.impact.basisBytes.value, 250_000);
  });

  it("keeps the per-resource median and flags a resource seen in one pass", () => {
    assert.equal(MEASURE_PASSES, 3);
    const weight = (total) => ({ numericValue: total, details: { items: [{ url: "https://x", totalBytes: total }] } });
    const combined = combinePassAudits([
      {
        "unused-javascript": { details: { items: [item("https://ici.radio-canada.ca/once.js", 100)] } },
        "total-byte-weight": weight(1_000_000),
      },
      {
        "unused-javascript": { details: { items: [item("https://ici.radio-canada.ca/often.js", 40)] } },
        "total-byte-weight": weight(2_000_000),
      },
      {
        "unused-javascript": { details: { items: [item("https://ici.radio-canada.ca/often.js", 80)] } },
        "total-byte-weight": weight(3_000_000),
      },
    ]);
    const report = buildFixReport({
      slug: "radio-canada",
      pageUrl,
      audits: combined,
      published,
      passCount: 3,
    });
    const once = report.fixes.find((entry) => entry.url.endsWith("/once.js"));
    const often = report.fixes.find((entry) => entry.url.endsWith("/often.js"));
    assert.equal(once.bytes.value, 100);
    assert.equal(once.passes, 1);
    assert.equal(often.bytes.value, 60);
    assert.equal(often.passes, 2);
    assert.equal(report.page.totalBytes.value, 2_000_000);
    const text = renderFixReport(report);
    const line = (name) => text.split("\n").find((entry) => entry.includes(name));
    assert.match(text, /Median of 3 navigations/);
    assert.match(line("once.js"), /fewer than 2 passes/);
    assert.equal(line("often.js").includes("fewer than 2 passes"), false);
  });

  it("treats two gtm tokens on the same tag as one resource", () => {
    const token = (gtm) => `https://www.googletagmanager.com/gtag/js?id=AW-949427785&l=dataLayerQueue&cx=c&gtm=${gtm}`;
    const kept = "https://www.googletagmanager.com/gtag/js?cx=c&id=AW-949427785&l=dataLayerQueue";
    assert.equal(normalizeResourceUrl(token("4e6bh1")), kept);
    assert.equal(normalizeResourceUrl(token("4e6bi0h2")), kept);
    assert.equal(
      normalizeResourceUrl("https://connect.facebook.net/en_US/fbevents.js?v=2.9.441"),
      "https://connect.facebook.net/en_US/fbevents.js?v=2.9.441",
    );
    assert.equal(normalizeResourceUrl("https://cdn.example/app.js?v=abf59d23deadbeef"), "https://cdn.example/app.js");
    assert.equal(normalizeResourceUrl("https://cdn.example/app.js?cb=1&_=1700000000"), "https://cdn.example/app.js");
    assert.equal(
      normalizeResourceUrl("https://www.statsradio.com/js/RadioAnalytics.js?ts=1796107966360"),
      "https://www.statsradio.com/js/RadioAnalytics.js",
    );
    assert.equal(
      normalizeResourceUrl("https://ici.radio-canada.ca/widget.js?bust=2.02611251e%2B07"),
      "https://ici.radio-canada.ca/widget.js",
    );

    const gtag = (gtm, bytes) => ({
      "unused-javascript": { details: { items: [item(token(gtm), bytes)] } },
      "total-byte-weight": { numericValue: 2_000_000, details: { items: [] } },
    });
    const combined = combinePassAudits([gtag("4e6bh1", 40_000), gtag("4e6bi0h2", 42_000), gtag("4e6bh1", 44_000)]);
    const report = buildFixReport({ slug: "radio-canada", pageUrl, audits: combined, published, passCount: 3 });
    const rows = report.fixes.filter((entry) => entry.url.includes("gtag/js"));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].url, kept);
    assert.equal(rows[0].passes, 3);
    assert.equal(rows[0].bytes.value, 42_000);
    assert.equal(report.overlap.lineItemSum, 42_000);
    assert.equal(report.impact.basisBytes.value, 42_000);

    const single = buildFixReport({
      slug: "radio-canada",
      pageUrl,
      audits: {
        "unused-javascript": { details: { items: [item(token("4e6bh1"), 40_308), item(token("4e6bi0h2"), 42_620)] } },
        "total-byte-weight": { numericValue: 2_000_000, details: { items: [] } },
      },
      published,
    });
    assert.equal(single.fixes.filter((entry) => entry.url.includes("gtag/js")).length, 1);
    assert.equal(single.impact.basisBytes.value, 42_620);
    assert.equal(single.overlap.lineItemSum, 42_620);
  });

  it("covers the audits the spike asked for", () => {
    const ids = FIX_AUDITS.map((entry) => entry.id);
    for (const id of ["unused-javascript", "unused-css-rules", "modern-image-formats", "uses-long-cache-ttl"]) {
      assert.ok(ids.includes(id));
    }
    assert.equal(FIX_AUDITS.find((entry) => entry.id === "uses-long-cache-ttl").firstVisit, false);
    assert.deepEqual(findingsFromAudit("nope", { details: { items: [item("https://x", 10)] } }, pageUrl), []);
  });
});
