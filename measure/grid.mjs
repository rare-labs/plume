import { yearly2025 } from "@tgwf/co2/data/electricity-maps";
import table from "../data/grid/consumption.json" with { type: "json" };

/** This edition's visitors are in Québec. Another province is a region code, not a guess. */
export const VISITOR_REGION = "CA-QC";

const quebecZone = yearly2025.data["CA-QC"];

/**
 * Electricity Maps' default carbon intensity is lifecycle. The open yearly file in CO2.js 0.19.0
 * is that default: zone CA-QC, calendar year 2025. The number is read from the file, not typed here.
 */
export const QUEBEC_LIFECYCLE = {
  code: "CA-QC",
  name: quebecZone.zone.zoneName,
  value: quebecZone.carbonIntensity.value,
  status: "measured",
  scope: "lifecycle",
  source:
    `Electricity Maps life-cycle yearly average, zone CA-QC, calendar year 2025, ` +
    `${quebecZone.carbonIntensity.value} ${quebecZone.carbonIntensity.unit}, republished in CO2.js 0.19.0. ` +
    "Electricity Maps carbon intensity defaults to life-cycle emission factors: plant construction, fuel, operation and decommissioning. " +
    "https://www.electricitymaps.com/data/methodology",
};

/**
 * Data centre and network fallback. Sustainable Web Design v4 hardcodes 494.
 * Ember's World total-generation intensity for 2020 is 493.221 gCO2e/kWh, which rounds to 494.
 * That Ember series gives hydro, wind, solar and nuclear a non-zero intensity, so it is lifecycle,
 * not a direct stack emission. It is a different publisher and year from the Québec factor.
 */
export const DEFAULT_GRID = {
  value: 494,
  status: "assumed",
  scope: "lifecycle",
  source:
    "CO2.js 0.19.0 Sustainable Web Design v4 global grid intensity, 494 g/kWh. " +
    "Sustainable Web Design v4 takes it from Ember's World CO2 intensity. " +
    "Ember's yearly generation file gives World total generation in 2020 as 493.221 gCO2e/kWh, which rounds to 494, " +
    "and gives hydro, wind, solar and nuclear a non-zero intensity, so this factor is lifecycle rather than a direct stack emission. " +
    "Used for the network, and for the data centre when the server region is not declared. " +
    "An IP geolocation of the origin or of a CDN edge is not a declared region.",
};

function sourceFor(region) {
  const year = `${table.year}${table.preliminary ? " (preliminary)" : ""}`;
  const reading =
    `${table.inventory} ${table.part}, Table ${region.table}, direct consumption intensity (operational inventory, not lifecycle), ` +
    `${year}, ${region.value} ${table.unit}. ${table.url}`;
  return region.note ? `${region.note} ${reading}` : reading;
}

const inventoryRegions = table.regions.filter((region) => region.code !== "CA-QC");
const regionEntries = inventoryRegions.map((region) => [
  region.code,
  {
    code: region.code,
    name: region.name,
    table: region.table,
    value: region.value,
    status: region.status,
    scope: "direct",
    source: sourceFor(region),
  },
]);
const afterNewBrunswick = regionEntries.findIndex(([code]) => code === "CA-NB");
regionEntries.splice(afterNewBrunswick + 1, 0, [
  QUEBEC_LIFECYCLE.code,
  {
    code: QUEBEC_LIFECYCLE.code,
    name: QUEBEC_LIFECYCLE.name,
    table: null,
    value: QUEBEC_LIFECYCLE.value,
    status: QUEBEC_LIFECYCLE.status,
    scope: "lifecycle",
    source: QUEBEC_LIFECYCLE.source,
  },
]);

export const REGIONS = new Map(regionEntries);

export function regionIntensity(code) {
  const region = REGIONS.get(code);
  if (!region) return null;
  return { value: region.value, status: region.status, scope: region.scope, source: region.source };
}

export function deviceIntensity(region = VISITOR_REGION) {
  const intensity = regionIntensity(region);
  if (!intensity) throw new Error(`no grid intensity for visitor region ${region}`);
  return intensity;
}

/**
 * Server region only when it was declared. `quebec` is the declared flag in data/sites.json
 * (confirmedQuebec, and not a CDN). A region code is the same declaration for another province.
 * Anything else, including a CDN and an IP address, uses the global default.
 */
export function serverIntensity(hosting) {
  if (hosting === "quebec") return regionIntensity("CA-QC");
  if (typeof hosting === "string" && REGIONS.has(hosting)) return regionIntensity(hosting);
  return DEFAULT_GRID;
}

export const GRID_TABLE = table;
