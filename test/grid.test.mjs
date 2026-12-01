import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GRID,
  REGIONS,
  VISITOR_REGION,
  deviceIntensity,
  regionIntensity,
  serverIntensity,
} from "../measure/grid.mjs";
import { QUEBEC_GRID, assessPage } from "../measure/model.mjs";

test("every province and territory has a sourced consumption intensity", () => {
  const codes = [...REGIONS.keys()];
  assert.deepEqual(codes, [
    "CA",
    "CA-NL",
    "CA-PE",
    "CA-NS",
    "CA-NB",
    "CA-QC",
    "CA-ON",
    "CA-MB",
    "CA-SK",
    "CA-AB",
    "CA-BC",
    "CA-YT",
    "CA-NT",
    "CA-NU",
  ]);
  for (const code of codes) {
    const intensity = regionIntensity(code);
    assert.equal(typeof intensity.value, "number");
    assert.ok(intensity.value > 0);
    assert.ok(intensity.status === "measured" || intensity.status === "modelled");
    assert.match(intensity.source, /National Inventory Report 1990–2023/);
    assert.match(intensity.source, /Table A13/);
    assert.match(intensity.source, /2023 \(preliminary\)/);
    assert.match(intensity.source, /consumption intensity/);
  }
});

test("Québec visitors use Table A13–6, 1.9 g CO2 eq/kWh, not the old Electricity Maps factor", () => {
  const quebec = deviceIntensity();
  assert.equal(VISITOR_REGION, "CA-QC");
  assert.equal(quebec.value, 1.9);
  assert.equal(quebec.status, "measured");
  assert.match(quebec.source, /Table A13–6/);
  assert.equal(QUEBEC_GRID, 1.9);
  assert.equal(deviceIntensity("CA-ON").value, 59);
});

test("Prince Edward Island is New Brunswick's factor, because the table withholds its own", () => {
  const island = regionIntensity("CA-PE");
  assert.equal(island.value, regionIntensity("CA-NB").value);
  assert.equal(island.status, "modelled");
  assert.match(island.source, /Table A13–3 withholds/);
  assert.match(island.source, /Table A13–5/);
});

test("a server region is a declaration, and an IP address or a CDN is the global default", () => {
  const quebec = serverIntensity("quebec");
  assert.equal(quebec.value, 1.9);
  assert.equal(quebec.status, "measured");
  assert.equal(serverIntensity("CA-QC").value, 1.9);
  assert.equal(serverIntensity("CA-AB").value, 440);

  for (const hosting of ["unknown", "cdn", "192.0.2.1", "Montreal", "", null]) {
    const fallback = serverIntensity(hosting);
    assert.equal(fallback.value, DEFAULT_GRID.value);
    assert.equal(fallback.status, "assumed");
    assert.match(fallback.source, /IP geolocation/);
    assert.equal(fallback.value, 494);
  }
});

test("the device follows the visitor region and the data centre follows only a declared server", () => {
  const bytes = 2_000_000;
  const here = assessPage(bytes, "unknown");
  const declared = assessPage(bytes, "quebec");
  const ontarioVisitors = assessPage(bytes, "unknown", { deviceRegion: "CA-ON" });
  assert.equal(here.deviceGrid.value, 1.9);
  assert.equal(here.serverGrid.value, 494);
  assert.equal(declared.serverGrid.value, 1.9);
  assert.equal(ontarioVisitors.deviceGrid.value, 59);
  assert.equal(ontarioVisitors.serverGrid.value, 494);
  assert.equal(here.operationalKwh, declared.operationalKwh);
  assert.ok(declared.regionalGrams < here.regionalGrams);
  assert.ok(here.regionalGrams < ontarioVisitors.regionalGrams);
});
