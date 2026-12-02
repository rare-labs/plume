import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import {
  ANCHOR_RANK,
  ANCHOR_VISITS_PER_MONTH,
  CO2JS_VERSION,
  HOUSE_SPACE_HEAT_KWH,
  PANEL_KWH,
  QUEBEC_GRID,
  annualFromMedian,
  median,
} from "./model.mjs";
import { summarizeAvoidable } from "./avoidable.mjs";
import { PROTOCOL, RANK_PROFILE, isSplit } from "./protocol.mjs";
import { carryAvoidable } from "./carry-avoidable.mjs";
import { labelResults, reasonFor } from "./labels.mjs";

const lighthousePath = new URL("../data/raw/lighthouse-plv1.json", import.meta.url);
const resultsPath = new URL("../data/public/results.json", import.meta.url);

function readLighthouse() {
  try {
    return JSON.parse(readFileSync(lighthousePath, "utf8"));
  } catch {
    return { sites: [] };
  }
}

function readPreviousResults() {
  try {
    return JSON.parse(readFileSync(resultsPath, "utf8"));
  } catch {
    return null;
  }
}

const crawl = JSON.parse(readFileSync(new URL("../data/raw/crawl-plv1.json", import.meta.url), "utf8"));
const lighthouseRun = readLighthouse();
const lighthouseBySlug = new Map((lighthouseRun.sites ?? []).map((site) => [site.slug, site]));
if (crawl.protocol !== PROTOCOL) throw new Error(`raw crawl is ${crawl.protocol}, expected ${PROTOCOL}`);

const round = (value) => (value == null ? null : Math.round(value));

const passTotals = (page) => page.passes.filter((pass) => pass.ok).map((pass) => pass.total);
const usable = (page) => page?.ok && !isSplit(passTotals(page));

/** Site value for one profile: median of the page medians, leaving out pages that served two versions. */
function profileSummary(site, profile) {
  const measured = site.pages.map((page) => page.profiles[profile]).filter(Boolean);
  const ok = measured.filter(usable);
  return {
    bytesMedian: round(median(ok.map((page) => page.total))),
    mediaBytesMedian: round(median(ok.map((page) => page.mediaBytes))),
    spread: ok.length ? Math.max(...ok.map((page) => page.spread ?? 0)) : null,
    unstable: ok.some((page) => page.unstable),
    passes: measured.length ? Math.max(...measured.map((page) => page.passCount)) : 0,
    pageCount: ok.length,
    excludedPages: measured.filter((page) => page.ok).length - ok.length,
  };
}

const sites = crawl.sites.map((site) => {
  const profiles = { desktop: profileSummary(site, "desktop"), mobile: profileSummary(site, "mobile") };
  const rank = profiles[RANK_PROFILE];
  const medianBytes = rank.bytesMedian;
  const home = site.pages.find((page) => page.role === "homepage")?.profiles[RANK_PROFILE];
  const annual = medianBytes == null ? null : annualFromMedian(medianBytes, site.cruxRank, site.hosting);
  return {
    slug: site.slug,
    name: site.name,
    url: site.url,
    sector: site.sector,
    city: site.city,
    corridor: site.corridor,
    lat: site.lat,
    lng: site.lng,
    place: site.place,
    hosting: site.hosting,
    grade: annual?.grade ?? null,
    mwh: annual ? annual.operationalKwhYear / 1000 : null,
    tonnes: annual ? annual.tonnesYear : null,
    orgCad: annual?.orgCadYear ?? null,
    visitorCad: annual?.visitorCadYear ?? null,
    wh: annual ? annual.operationalKwh * 1000 : null,
    grams: annual?.regionalGrams ?? null,
    bytesMedian: medianBytes,
    bytesHome: usable(home) ? home.total : null,
    pageCount: rank.pageCount,
    cruxRank: site.cruxRank,
    visitsPerMonth: annual?.visitsPerMonth ?? null,
    basket: {
      seed: site.sample?.seed ?? null,
      urls: (site.pages ?? []).map((page) => page.url).filter((url) => typeof url === "string"),
    },
    profiles,
    avoidable: summarizeAvoidable(
      lighthouseBySlug.get(site.slug),
      medianBytes,
      site.cruxRank,
      site.hosting,
      lighthouseRun.savedAt,
    ),
  };
});

const ranked = sites.filter((site) => site.mwh != null);
const totalMwh = ranked.reduce((sum, site) => sum + site.mwh, 0);
const totalTonnes = ranked.reduce((sum, site) => sum + site.tonnes, 0);

const cityMap = new Map();
for (const site of ranked) {
  const current = cityMap.get(site.corridor) || {
    id: site.corridor === "Montréal" ? "montreal" : "quebec",
    name: site.corridor,
    lat: site.corridor === "Montréal" ? 45.5 : 46.81,
    lng: site.corridor === "Montréal" ? -73.62 : -71.21,
    sites: 0,
    mwh: 0,
  };
  current.sites += 1;
  current.mwh += site.mwh;
  cityMap.set(site.corridor, current);
}

const results = {
  product: "Plume",
  edition: "Québec",
  measuredLabel: new Date().toISOString().slice(0, 10),
  preview: false,
  method: {
    co2js: CO2JS_VERSION,
    compare:
      "Median transferred bytes across the homepage and a small basket of interior pages (PLv1 desktop, see METHODS.md), multiplied by a visit scenario set by the origin's CrUX Canada rank.",
    quebecGridGPerKwh: QUEBEC_GRID,
    quebecGridSource: "CO2.js 0.19.0 Electricity Maps yearly 2025 zone CA-QC",
    anchorRank: ANCHOR_RANK,
    anchorVisitsPerMonth: ANCHOR_VISITS_PER_MONTH,
    crux: "Chrome UX Report, Canada, October 2026, Internet Health Report country list",
  },
  totals: {
    mwh: totalMwh,
    tonnes: totalTonnes,
    houses: (totalMwh * 1000) / HOUSE_SPACE_HEAT_KWH,
    panels: (totalMwh * 1000) / PANEL_KWH,
    sites: sites.length,
    measured: ranked.length,
  },
  cities: [...cityMap.values()],
  sites,
};

mkdirSync(new URL("../data/public", import.meta.url), { recursive: true });
const reasons = Object.fromEntries(crawl.sites.map((site) => [site.slug, reasonFor(site)]));
const labelledResults = carryAvoidable(
  labelResults(results, { protocol: PROTOCOL, reasons }),
  readPreviousResults(),
  existsSync(lighthousePath),
);
writeFileSync(resultsPath, JSON.stringify(labelledResults, null, 2));
console.log(`wrote ${ranked.length}/${sites.length} measured sites, ${totalMwh.toFixed(1)} MWh`);
