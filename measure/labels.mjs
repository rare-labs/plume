import { emptyAvoidable } from "./avoidable.mjs";
import {
  ANCHOR_RANK,
  ANCHOR_VISITS_PER_MONTH,
  CO2JS_VERSION,
  HOUSE_SPACE_HEAT_KWH,
  PANEL_KWH,
  QUEBEC_GRID,
} from "./model.mjs";

export const RESULTS_SCHEMA_VERSION = "2.1.0";
export const STATUSES = ["measured", "modelled", "assumed"];

const CARBON_MODEL = `CO2.js ${CO2JS_VERSION}, Sustainable Web Design v4, device on the Québec grid (${QUEBEC_GRID} g/kWh)`;
const VISITS = `Visit scenario from the CrUX Canada rank: rank ${ANCHOR_RANK} = ${ANCHOR_VISITS_PER_MONTH} visits/month, scaled by 1/rank`;

export const SOURCES = {
  bytes: (protocol) =>
    protocol ? `${protocol} desktop median transfer, METHODS.md` : "Plume crawl before PLv1: one cold load per page",
  mobileBytes: (protocol) => `${protocol} mobile median transfer, METHODS.md`,
  pageCount: (protocol) => `Pages measured with ${protocol ?? "the pre-PLv1 crawl"}`,
  crux: "Chrome UX Report, Canada, October 2026, rank bucket",
  visits: VISITS,
  energy: `${CARBON_MODEL}, × visits`,
  carbon: `${CARBON_MODEL}, × visits`,
  perPage: CARBON_MODEL,
  grade: `CO2.js ${CO2JS_VERSION} Sustainable Web Design v4 rating of the median page`,
  orgCost: "CloudFront CAD bandwidth bands and Hydro-Québec rate M for a Québec server, × visits",
  visitorCost: "Hydro-Québec rate D for the visitor's device energy, × visits",
  place: "data/sites.json: placed by hand at the organization's address",
  corridor: "Hand-placed corridor centre",
  hostingQuebec: "Server confirmed in Québec and no CDN in the response headers",
  hostingCdn: "CDN found in the homepage response headers",
  hostingUnknown: "No CDN header and no confirmed location; the carbon model uses the global grid for the data centre",
  houses: `Total electricity ÷ ${HOUSE_SPACE_HEAT_KWH} kWh, one Québec house's yearly space heating`,
  panels: `Total electricity ÷ ${PANEL_KWH} kWh, one solar panel's yearly output in Québec`,
  count: "Count of organizations in data/sites.json",
  countMeasured: "Count of organizations with a measured page weight",
  avoidableBytes:
    "Lighthouse 12.8.2 wastedBytes summed over the audits named in METHODS.md, desktop, PlumeBot, DevTools network and 30 s cut-off aligned with PLv1",
  lighthouseTotal:
    "Lighthouse 12.8.2 total-byte-weight, desktop, PlumeBot, DevTools network and 30 s cut-off aligned with PLv1",
  avoidableShare:
    "Median avoidable bytes divided by the PLv1 desktop median. Null when those totals differ by more than 20%.",
  avoidableYear:
    "Avoidable bytes × the CrUX visit scenario × CO2.js 0.19.0 Sustainable Web Design v4, Québec grid 41 g/kWh. Estimate.",
  grid: "Electricity Maps 2025 yearly average, zone CA-QC, shipped in CO2.js",
  anchor: "Plume visit scenario anchor",
};

export const labelled = (value, status, source) => ({ value: value ?? null, status, source });
const measured = (value, source) => labelled(value, "measured", source);
const modelled = (value, source) => labelled(value, "modelled", source);
const assumed = (value, source) => labelled(value, "assumed", source);

export function labelAvoidable(plain = emptyAvoidable()) {
  const stamp = plain.measuredOn ? ` Measured ${plain.measuredOn}.` : "";
  return {
    bytes: measured(plain.bytes, SOURCES.avoidableBytes + stamp),
    lhBytes: measured(plain.lhBytes, SOURCES.lighthouseTotal + stamp),
    share: modelled(plain.share, SOURCES.avoidableShare),
    reliable: Boolean(plain.reliable),
    yearlyKwh: modelled(plain.yearlyKwh, SOURCES.avoidableYear),
    yearlyTonnes: modelled(plain.yearlyTonnes, SOURCES.avoidableYear),
    pages: (plain.pages ?? []).map((page) => ({
      url: page.url,
      wastedBytes: measured(page.wastedBytes, SOURCES.avoidableBytes),
      totalBytes: measured(page.totalBytes, SOURCES.lighthouseTotal),
    })),
  };
}

export function labelHosting(hosting) {
  if (hosting === "quebec") return measured("quebec", SOURCES.hostingQuebec);
  if (hosting === "cdn") return measured("cdn", SOURCES.hostingCdn);
  return assumed("unknown", SOURCES.hostingUnknown);
}

function labelProfile(profile, source) {
  return {
    bytesMedian: measured(profile.bytesMedian, source),
    mediaBytesMedian: measured(profile.mediaBytesMedian, source),
    spread: measured(profile.spread, source),
    unstable: profile.unstable,
    passes: measured(profile.passes, source),
    pageCount: measured(profile.pageCount, source),
    excludedPages: measured(profile.excludedPages, source),
  };
}

/**
 * @param {object} site plain site as compute.mjs builds it
 * @param {string|null} protocol
 * @param {string|null} reason why the site has no measurement, when it has none
 */
export function labelSite(site, protocol, reason = null) {
  const out = {
    slug: site.slug,
    name: site.name,
    url: site.url,
    sector: site.sector,
    city: site.city,
    corridor: site.corridor,
    place: site.place,
    lat: assumed(site.lat, SOURCES.place),
    lng: assumed(site.lng, SOURCES.place),
    hosting: labelHosting(site.hosting),
    grade: modelled(site.grade, SOURCES.grade),
    mwh: modelled(site.mwh, SOURCES.energy),
    tonnes: modelled(site.tonnes, SOURCES.carbon),
    orgCad: modelled(site.orgCad, SOURCES.orgCost),
    visitorCad: modelled(site.visitorCad, SOURCES.visitorCost),
    wh: modelled(site.wh, SOURCES.perPage),
    grams: modelled(site.grams, SOURCES.perPage),
    bytesMedian: measured(site.bytesMedian, SOURCES.bytes(protocol)),
    bytesHome: measured(site.bytesHome, SOURCES.bytes(protocol)),
    pageCount: measured(site.pageCount, SOURCES.pageCount(protocol)),
    cruxRank: measured(site.cruxRank, SOURCES.crux),
    visitsPerMonth: modelled(site.visitsPerMonth, SOURCES.visits),
    avoidable: labelAvoidable(site.avoidable),
  };
  if (site.basket) {
    out.basket = {
      seed: site.basket.seed ?? null,
      urls: Array.isArray(site.basket.urls) ? site.basket.urls.filter((url) => typeof url === "string") : [],
    };
  }
  if (protocol) out.protocol = protocol;
  if (site.profiles) {
    out.profiles = {
      desktop: labelProfile(site.profiles.desktop, SOURCES.bytes(protocol)),
      mobile: labelProfile(site.profiles.mobile, SOURCES.mobileBytes(protocol)),
    };
  }
  if (site.bytesMedian == null) out.reason = reason || "No page could be measured.";
  return out;
}

export function labelResults(plain, { protocol = null, reasons = {} } = {}) {
  return {
    schemaVersion: RESULTS_SCHEMA_VERSION,
    product: plain.product,
    edition: plain.edition,
    ...(protocol ? { protocol } : {}),
    measuredLabel: plain.measuredLabel,
    preview: plain.preview,
    method: {
      co2js: plain.method.co2js,
      compare: plain.method.compare,
      quebecGridGPerKwh: modelled(plain.method.quebecGridGPerKwh, SOURCES.grid),
      quebecGridSource: plain.method.quebecGridSource,
      anchorRank: assumed(plain.method.anchorRank, SOURCES.anchor),
      anchorVisitsPerMonth: assumed(plain.method.anchorVisitsPerMonth, SOURCES.anchor),
      crux: plain.method.crux,
    },
    totals: {
      mwh: modelled(plain.totals.mwh, SOURCES.energy),
      tonnes: modelled(plain.totals.tonnes, SOURCES.carbon),
      houses: modelled(plain.totals.houses, SOURCES.houses),
      panels: modelled(plain.totals.panels, SOURCES.panels),
      sites: measured(plain.totals.sites, SOURCES.count),
      measured: measured(plain.totals.measured, SOURCES.countMeasured),
    },
    cities: plain.cities.map((city) => ({
      id: city.id,
      name: city.name,
      lat: assumed(city.lat, SOURCES.corridor),
      lng: assumed(city.lng, SOURCES.corridor),
      sites: measured(city.sites, SOURCES.countMeasured),
      mwh: modelled(city.mwh, SOURCES.energy),
    })),
    sites: plain.sites.map((site) => labelSite(site, protocol, reasons[site.slug])),
  };
}

/** Why a crawled site has no measurement, from its raw PLv1 pages. */
export function reasonFor(rawSite) {
  if (rawSite.blockedBy) {
    return `Bot protection (${rawSite.blockedBy}) answers PlumeBot with a challenge page instead of the site.`;
  }
  if (!rawSite.pages?.length) {
    return rawSite.skipped?.length ? "robots.txt disallows PlumeBot on this site." : "No page could be loaded.";
  }
  const errors = rawSite.pages.map((page) => page.profiles?.desktop?.error ?? page.error).filter(Boolean);
  if (errors.length) return errors[0];
  if (rawSite.pages.some((page) => page.profiles?.desktop?.split)) {
    return "Every page served two different versions across passes, so no median was kept.";
  }
  return "No page could be measured.";
}
