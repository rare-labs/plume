import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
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

const crawl = JSON.parse(readFileSync(new URL("../data/raw/crawl.json", import.meta.url), "utf8"));

const sites = crawl.map((site) => {
  const okPages = site.pages.filter((page) => page.ok);
  const bytes = okPages.map((page) => page.bytes);
  const medianBytes = median(bytes);
  const home = site.pages.find((page) => page.role === "homepage");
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
    hosting: site.hosting === "unknown" ? "cdn" : site.hosting,
    hostingMeasured: site.hosting,
    grade: annual?.grade ?? null,
    mwh: annual ? annual.operationalKwhYear / 1000 : null,
    tonnes: annual ? annual.tonnesYear : null,
    orgCad: annual?.orgCadYear ?? null,
    visitorCad: annual?.visitorCadYear ?? null,
    wh: annual ? annual.operationalKwh * 1000 : null,
    grams: annual?.regionalGrams ?? null,
    bytesMedian: medianBytes,
    bytesHome: home?.ok ? home.bytes : null,
    pages: site.pages.map((page) => ({
      role: page.role,
      url: page.url,
      ok: page.ok,
      bytes: page.ok ? page.bytes : null,
    })),
    cruxRank: site.cruxRank,
    visitsPerMonth: annual?.visitsPerMonth ?? null,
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
    compare: "Median transferred bytes across the homepage and a small basket of interior pages, multiplied by a visit scenario set by the origin's CrUX Canada rank.",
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
writeFileSync(new URL("../data/public/results.json", import.meta.url), JSON.stringify(results, null, 2));
console.log(`wrote ${ranked.length}/${sites.length} measured sites, ${totalMwh.toFixed(1)} MWh`);
