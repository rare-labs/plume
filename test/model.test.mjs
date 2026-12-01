import assert from "node:assert/strict";
import test from "node:test";
import { QUEBEC_GRID, assessPage, median, visitsPerMonth } from "../measure/model.mjs";

test("Québec intensity is the inventory consumption factor, not Electricity Maps", () => {
  assert.equal(QUEBEC_GRID, 1.9);
});

test("CrUX rank weights a top-1000 origin at the anchor and a top-5000 origin at one fifth", () => {
  assert.equal(visitsPerMonth(1000), 5_000_000);
  assert.equal(visitsPerMonth(5000), 1_000_000);
});

test("median picks the middle page", () => {
  assert.equal(median([10, 50, 30]), 30);
  assert.equal(median([10, 40]), 25);
});

test("a heavy page is grade F on the published global scale", () => {
  const heavy = assessPage(5_540_000, "cdn");
  assert.equal(heavy.grade, "F");
  assert.ok(heavy.operationalKwh > 0.001 && heavy.operationalKwh < 0.0012);
});

test("a confirmed Québec server has lower regional carbon than a CDN server", () => {
  const quebec = assessPage(2_000_000, "quebec");
  const cdn = assessPage(2_000_000, "cdn");
  assert.ok(quebec.regionalGrams < cdn.regionalGrams);
});
