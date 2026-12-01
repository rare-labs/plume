import table from "../data/grid/consumption.json" with { type: "json" };

/** This edition's visitors are in Québec. Another province is a region code, not a guess. */
export const VISITOR_REGION = "CA-QC";

/**
 * Data centre and network fallback. Sustainable Web Design's own global intensity.
 * An IP geolocation of the origin, or of a CDN edge, is not a region.
 */
export const DEFAULT_GRID = {
  value: 494,
  status: "assumed",
  source:
    "CO2.js 0.19.0 Sustainable Web Design v4 global grid intensity, 494 g/kWh. Used for the network, and for the data centre when the server region is not declared. An IP geolocation of the origin or of a CDN edge is not a declared region.",
};

function sourceFor(region) {
  const year = `${table.year}${table.preliminary ? " (preliminary)" : ""}`;
  const reading = `${table.inventory} ${table.part}, Table ${region.table}, consumption intensity, ${year}, ${region.value} ${table.unit}. ${table.url}`;
  return region.note ? `${region.note} ${reading}` : reading;
}

export const REGIONS = new Map(
  table.regions.map((region) => [
    region.code,
    {
      code: region.code,
      name: region.name,
      table: region.table,
      value: region.value,
      status: region.status,
      source: sourceFor(region),
    },
  ]),
);

export function regionIntensity(code) {
  const region = REGIONS.get(code);
  if (!region) return null;
  return { value: region.value, status: region.status, source: region.source };
}

export function deviceIntensity(region = VISITOR_REGION) {
  const intensity = regionIntensity(region);
  if (!intensity) throw new Error(`no consumption intensity for visitor region ${region}`);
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
