import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  AVOIDABLE_AUDITS,
  LIGHTHOUSE_QUIET_FLOOR_MS,
  aggregateAvoidable,
  devtoolsKbps,
  lighthouseSettings,
  lighthouseThrottling,
  pageFromLighthouse,
  sigfigs,
  summarizeAvoidable,
  totalsAgree,
  wastedFromAudits,
  yearlyImpact,
} from "../measure/avoidable.mjs";
import { labelAvoidable } from "../measure/labels.mjs";
import { NETWORK, PROFILES, END_OF_LOAD, RANK_PROFILE } from "../measure/protocol.mjs";
import { QUEBEC_GRID } from "../measure/model.mjs";

test("DevTools throughput matches the PLv1 byte rates", () => {
  const throttling = lighthouseThrottling();
  assert.equal(Math.floor((throttling.downloadThroughputKbps * 1024) / 8), NETWORK.downloadBitsPerSecond / 8);
  assert.equal(Math.floor((throttling.uploadThroughputKbps * 1024) / 8), NETWORK.uploadBitsPerSecond / 8);
  assert.equal(throttling.requestLatencyMs, NETWORK.latencyMs);
  assert.equal(throttling.cpuSlowdownMultiplier, NETWORK.cpuThrottling);
  assert.equal(devtoolsKbps(10_000_000), 10_000_000 / 1024);
});

test("the pass uses the rank profile, the 30 s cut-off and the PlumeBot agent it is given", () => {
  const settings = lighthouseSettings("Mozilla/5.0 PlumeBot/1.0");
  assert.equal(settings.formFactor, RANK_PROFILE);
  assert.equal(settings.screenEmulation.width, PROFILES.desktop.width);
  assert.equal(settings.screenEmulation.height, PROFILES.desktop.height);
  assert.equal(settings.screenEmulation.deviceScaleFactor, PROFILES.desktop.deviceScaleFactor);
  assert.equal(settings.screenEmulation.mobile, false);
  assert.equal(settings.throttlingMethod, "devtools");
  assert.equal(settings.maxWaitForLoad, END_OF_LOAD.hardCapMs);
  assert.equal(settings.emulatedUserAgent, "Mozilla/5.0 PlumeBot/1.0");
  assert.deepEqual(settings.onlyAudits, [...AVOIDABLE_AUDITS, "total-byte-weight"]);
  assert.equal(LIGHTHOUSE_QUIET_FLOOR_MS, 5250);
});

test("wasted bytes are the sum of the audit items, without counting sub-items twice", () => {
  const lhr = {
    audits: {
      "unused-javascript": {
        details: { items: [{ wastedBytes: 1000, subItems: { items: [{ wastedBytes: 1000 }] } }, { wastedBytes: 20 }] },
      },
      "unused-css-rules": { details: { items: [{ wastedBytes: 250.4 }, { wastedBytes: 0 }, { wastedBytes: -5 }] } },
      "modern-image-formats": { details: { items: [] } },
      "total-byte-weight": { numericValue: 50_000.2 },
    },
  };
  const page = pageFromLighthouse(lhr);
  assert.equal(page.ok, true);
  assert.equal(page.wastedBytes, 1270);
  assert.equal(page.totalBytes, 50_000);
  assert.equal(page.byAudit["unused-javascript"], 1020);
  assert.equal(page.byAudit["unused-css-rules"], 250);
  assert.equal(wastedFromAudits(lhr.audits).byAudit["offscreen-images"], 0);
});

test("a page under the minimum size is not an avoidable measurement", () => {
  const page = pageFromLighthouse({ audits: { "total-byte-weight": { numericValue: 1000 } } });
  assert.equal(page.ok, false);
  assert.equal(page.wastedBytes, null);
  assert.match(page.error, /minimum size/);
});

test("the share is the median waste over the PLv1 median, withheld past a 20% gap", () => {
  assert.equal(totalsAgree(120, 100), true);
  assert.equal(totalsAgree(80, 100), true);
  assert.equal(totalsAgree(121, 100), false);
  assert.equal(totalsAgree(79, 100), false);

  const close = aggregateAvoidable(
    [
      { ok: true, wastedBytes: 100, totalBytes: 1000 },
      { ok: true, wastedBytes: 300, totalBytes: 1100 },
      { ok: false, wastedBytes: 9_000, totalBytes: 9_000 },
    ],
    1000,
  );
  assert.equal(close.bytes, 200);
  assert.equal(close.lhBytes, 1050);
  assert.equal(close.reliable, true);
  assert.equal(close.share, 0.2);

  const radio = aggregateAvoidable([{ ok: true, wastedBytes: 2_000_000, totalBytes: 9_000_000 }], 6_931_441);
  assert.equal(radio.reliable, false);
  assert.equal(radio.share, null);

  const missing = aggregateAvoidable([], 6_931_441);
  assert.equal(missing.bytes, null);
  assert.equal(missing.reliable, false);
  assert.equal(missing.share, null);
});

test("a page whose audit sum exceeds its total is published at the total", () => {
  const capped = aggregateAvoidable(
    [
      { ok: true, wastedBytes: 5_000, totalBytes: 3_000 },
      { ok: true, wastedBytes: 1_000, totalBytes: 4_000 },
    ],
    4_000,
  );
  assert.equal(capped.bytes, 2_000);
  assert.equal(capped.lhBytes, 3_500);
  assert.equal(capped.reliable, true);
  assert.equal(capped.share, 0.5);
});

test("yearly impact uses the visit scenario and Sustainable Web Design on the Québec grid", () => {
  const impact = yearlyImpact(500_000, 1000, "cdn");
  assert.ok(impact.kwh > 0);
  assert.ok(impact.tonnes > 0);
  assert.equal(QUEBEC_GRID, 41);
  const site = summarizeAvoidable(
    { pages: [{ ok: true, url: "https://example.ca/", wastedBytes: 500_000, totalBytes: 1_000_000 }] },
    1_000_000,
    1000,
    "cdn",
  );
  assert.equal(site.yearlyKwh, impact.kwh);
  assert.equal(site.yearlyTonnes, impact.tonnes);
  assert.equal(site.share, 0.5);
  assert.deepEqual(site.pages, [{ url: "https://example.ca/", wastedBytes: 500_000, totalBytes: 1_000_000 }]);
  assert.equal(summarizeAvoidable(undefined, null, 1000, "unknown").yearlyKwh, null);
});

test("the estimate rounds to two significant figures", () => {
  assert.equal(sigfigs(46.56), 47);
  assert.equal(sigfigs(1.26), 1.3);
  assert.equal(sigfigs(0.0962), 0.096);
  assert.equal(sigfigs(1234), 1200);
  assert.equal(sigfigs(0), 0);
  assert.equal(sigfigs(null), null);
});

test("published avoidable blocks are the aggregation of their pages", () => {
  const results = JSON.parse(readFileSync(new URL("../data/public/results.json", import.meta.url), "utf8"));
  for (const site of results.sites) {
    const summary = summarizeAvoidable(
      {
        pages: site.avoidable.pages.map((page) => ({
          ok: true,
          url: page.url,
          wastedBytes: page.wastedBytes.value,
          totalBytes: page.totalBytes.value,
        })),
      },
      site.bytesMedian.value,
      site.cruxRank.value,
      site.hosting.value,
    );
    assert.equal(site.avoidable.bytes.value, summary.bytes, site.slug);
    assert.equal(site.avoidable.lhBytes.value, summary.lhBytes, site.slug);
    assert.equal(site.avoidable.reliable, summary.reliable, site.slug);
    assert.equal(site.avoidable.share.value, summary.share, site.slug);
    assert.equal(site.avoidable.yearlyKwh.value, summary.yearlyKwh, site.slug);
    assert.equal(site.avoidable.yearlyTonnes.value, summary.yearlyTonnes, site.slug);
    assert.equal(site.avoidable.bytes.status, "measured", site.slug);
    assert.equal(site.avoidable.share.status, "modelled", site.slug);
    assert.equal(site.avoidable.yearlyTonnes.status, "modelled", site.slug);
  }
});

test("avoidable numbers keep a measured or modelled status", () => {
  const labelled = labelAvoidable({
    bytes: 200,
    lhBytes: 1000,
    share: 0.2,
    reliable: true,
    yearlyKwh: 12.5,
    yearlyTonnes: 0.04,
    pages: [{ url: "https://example.ca/", wastedBytes: 200, totalBytes: 1000 }],
  });
  assert.equal(labelled.bytes.status, "measured");
  assert.equal(labelled.lhBytes.status, "measured");
  assert.equal(labelled.share.status, "modelled");
  assert.equal(labelled.share.value, 0.2);
  assert.equal(labelled.yearlyTonnes.status, "modelled");
  assert.match(labelled.yearlyTonnes.source, /41 gCO2eq\/kWh, Electricity Maps 2025 zone CA-QC/);
  assert.match(labelled.yearlyTonnes.source, /Estimate/);
  assert.equal(labelled.pages[0].wastedBytes.status, "measured");

  const withheld = labelAvoidable({
    bytes: 200,
    lhBytes: 9000,
    share: null,
    reliable: false,
    yearlyKwh: 1,
    yearlyTonnes: 1,
    pages: [],
  });
  assert.equal(withheld.reliable, false);
  assert.equal(withheld.share.value, null);
  assert.equal(withheld.share.status, "modelled");
});
