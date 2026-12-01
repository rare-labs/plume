import { co2 } from "@tgwf/co2";
import { DEFAULT_GRID, deviceIntensity, serverIntensity, VISITOR_REGION } from "./grid.mjs";

export const CO2JS_VERSION = "0.19.0";
export const QUEBEC_GRID = deviceIntensity(VISITOR_REGION).value;
export const GLOBAL_GRID = DEFAULT_GRID.value;
export const ANCHOR_RANK = 1000;
export const ANCHOR_VISITS_PER_MONTH = 5_000_000;
export const HOUSE_SPACE_HEAT_KWH = 12_540;
export const PANEL_KWH = 476;
export const ROOF_KWH = 11_900;
export const CAD_PER_USD = 1.4247;
export const RATE_M_CAD_PER_KWH = 0.06292;
export const RATE_D_CAD_PER_KWH = 0.11142;

const CLOUDFRONT_BANDS = [
  { throughGb: 1_000, usdPerGb: 0 },
  { throughGb: 10_000, usdPerGb: 0.085 },
  { throughGb: 50_000, usdPerGb: 0.08 },
  { throughGb: 150_000, usdPerGb: 0.06 },
  { throughGb: 500_000, usdPerGb: 0.04 },
  { throughGb: 1_000_000, usdPerGb: 0.03 },
  { throughGb: 5_000_000, usdPerGb: 0.025 },
  { throughGb: Infinity, usdPerGb: 0.02 },
];

const model = new co2({ model: "swd", version: 4 }).SustainableWebDesignV4();

export function visitsPerMonth(rank) {
  if (!rank) return null;
  return ANCHOR_VISITS_PER_MONTH * (ANCHOR_RANK / rank);
}

export function cloudfrontUsdPerMonth(gb) {
  let previous = 0;
  let cost = 0;
  for (const band of CLOUDFRONT_BANDS) {
    const slice = Math.min(gb, band.throughGb) - previous;
    if (slice > 0) cost += slice * band.usdPerGb;
    previous = band.throughGb;
    if (gb <= band.throughGb) break;
  }
  return cost;
}

export function assessPage(bytes, hosting, { deviceRegion = VISITOR_REGION } = {}) {
  const device = deviceIntensity(deviceRegion);
  const server = serverIntensity(hosting);
  const options = {
    gridIntensity: {
      device: { value: device.value },
      dataCenter: { value: server.value },
      network: { value: DEFAULT_GRID.value },
    },
  };
  const regional = model.perByte(bytes, false, true, false, options);
  const graded = model.perByte(bytes, false, false, true);
  const energy = model.operationalEnergyPerSegment(bytes);
  const operationalKwh = energy.dataCenter + energy.network + energy.device;
  return {
    grade: graded.rating,
    operationalKwh,
    regionalGrams: regional.total,
    deviceKwh: energy.device,
    dataCenterKwh: energy.dataCenter,
    deviceGrid: device,
    serverGrid: server,
  };
}

export function annualFromMedian(bytes, rank, hosting) {
  const visits = visitsPerMonth(rank);
  const page = assessPage(bytes, hosting);
  const operationalKwhYear = page.operationalKwh * visits * 12;
  const tonnesYear = (page.regionalGrams * visits * 12) / 1e6;
  const gbMonth = (bytes / 1e9) * visits;
  const bandwidthCad = cloudfrontUsdPerMonth(gbMonth) * 12 * CAD_PER_USD;
  const hostingElectricityCad = hosting === "quebec" ? page.dataCenterKwh * visits * 12 * RATE_M_CAD_PER_KWH : 0;
  const visitorCad = page.deviceKwh * visits * 12 * RATE_D_CAD_PER_KWH;
  return {
    ...page,
    visitsPerMonth: visits,
    operationalKwhYear,
    tonnesYear,
    orgCadYear: bandwidthCad + hostingElectricityCad,
    visitorCadYear: visitorCad,
    bandwidthCadYear: bandwidthCad,
  };
}

export function median(values) {
  const sorted = [...values].filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
