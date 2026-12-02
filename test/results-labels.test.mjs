import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { labelHosting, labelSite, reasonFor } from "../measure/labels.mjs";
import { checkResults, findBareNumbers } from "../scripts/results-check.mjs";

const results = JSON.parse(readFileSync(new URL("../data/public/results.json", import.meta.url), "utf8"));
const site = (slug) => results.sites.find((entry) => entry.slug === slug);
const copy = () => structuredClone(results);

test("committed results.json is valid and has no number without a status", () => {
  assert.deepEqual(checkResults(results), []);
});

test("Bombardier, Le Devoir and Hopper hosting is unknown and assumed, never cdn", () => {
  for (const slug of ["bombardier", "le-devoir", "hopper"]) {
    assert.equal(site(slug).hosting.value, "unknown", slug);
    assert.equal(site(slug).hosting.status, "assumed", slug);
  }
  assert.deepEqual(labelHosting("unknown").value, "unknown");
  assert.equal(labelHosting("unknown").status, "assumed");
});

test("every unmeasured organization carries a reason", () => {
  for (const entry of results.sites.filter((candidate) => candidate.bytesMedian.value == null)) {
    assert.ok(entry.reason && entry.reason.length > 10, `${entry.slug} has no reason`);
  }
});

test("Hydro-Québec with only block pages is unmeasured and says why", () => {
  const raw = {
    slug: "hydro-quebec",
    pages: [
      {
        url: "https://www.hydroquebec.com/",
        profiles: { desktop: { ok: false, error: "Page was under the minimum size; treated as a block page." } },
      },
    ],
  };
  const reason = reasonFor(raw);
  assert.match(reason, /minimum size/);
  const labelled = labelSite(
    { slug: "hydro-quebec", hosting: "cdn", bytesMedian: null, grade: null, mwh: null, pageCount: 0, cruxRank: 1000 },
    "PLv1",
    reason,
  );
  assert.equal(labelled.reason, reason);
  assert.equal(labelled.bytesMedian.value, null);
  assert.equal(labelled.bytesMedian.status, "measured");
  assert.equal(labelled.mwh.status, "modelled");
});

test("a bot wall gives a reason that names the protection", () => {
  assert.match(reasonFor({ blockedBy: "imperva", pages: [] }), /imperva/);
});

test("measured bytes, modelled carbon, assumed defaults", () => {
  const radio = site("radio-canada");
  assert.equal(radio.bytesMedian.status, "measured");
  assert.equal(radio.mwh.status, "modelled");
  assert.equal(radio.tonnes.status, "modelled");
  assert.match(radio.tonnes.source, /CO2\.js 0\.19\.0, Sustainable Web Design v4.*41 g\/kWh/);
  assert.equal(results.method.anchorVisitsPerMonth.status, "assumed");
});

test("schema rejects a bare number", () => {
  const broken = copy();
  broken.sites[0].mwh = 12.5;
  assert.ok(checkResults(broken).some((problem) => problem.includes("/sites/0/mwh")));
  assert.deepEqual(findBareNumbers(broken), ["/sites/0/mwh"]);
});

test("schema rejects a new numeric field without a status", () => {
  const broken = copy();
  broken.totals.visitors = 1_000_000;
  assert.notDeepEqual(checkResults(broken), []);
});

test("schema rejects unknown hosting that claims to be measured, and an unmeasured site without a reason", () => {
  const hosting = copy();
  hosting.sites[0].hosting = { value: "unknown", status: "measured", source: "guess" };
  assert.notDeepEqual(checkResults(hosting), []);
  const reasonless = copy();
  reasonless.sites[0].bytesMedian = { value: null, status: "measured", source: "PLv1" };
  delete reasonless.sites[0].reason;
  assert.notDeepEqual(checkResults(reasonless), []);
});

test("an optional basket of strings stays on the site and still validates", () => {
  const plain = {
    slug: "radio-canada",
    hosting: "cdn",
    bytesMedian: 1,
    grade: "C",
    mwh: 1,
    pageCount: 2,
    cruxRank: 1000,
    basket: { seed: "radio-canada:2026-12", urls: ["https://ici.radio-canada.ca/info"] },
  };
  const labelled = labelSite(plain, "PLv1");
  assert.deepEqual(labelled.basket, plain.basket);
  const withBasket = copy();
  withBasket.sites[0].basket = plain.basket;
  assert.deepEqual(checkResults(withBasket), []);
});

test("a site whose every page is split says why it is unmeasured", () => {
  const page = { profiles: { desktop: { ok: true, split: true, error: null } } };
  assert.match(reasonFor({ slug: "x", pages: [page, page] }), /two different versions/);
});
