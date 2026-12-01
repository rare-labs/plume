import { createGunzip } from "node:zlib";
import { Readable } from "node:stream";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";
import { labelled } from "./labels.mjs";
import { RequestLedger } from "./ledger.mjs";
import { sigfigs } from "./avoidable.mjs";
import { ANCHOR_RANK, ANCHOR_VISITS_PER_MONTH, assessPage, visitsPerMonth } from "./model.mjs";
import { classifyBotWall } from "./pass.mjs";
import { CHROME_FLAGS, MIN_PAGE_BYTES, PROFILES, median, spread, userAgentFor } from "./protocol.mjs";
import { fetchRobots, isAllowed } from "./robots.mjs";

/** CrUX rank brackets published for country tables. A value is the top of its bracket. */
export const RANK_BRACKETS = [
  1_000, 5_000, 10_000, 50_000, 100_000, 500_000, 1_000_000, 5_000_000, 10_000_000, 50_000_000,
];

/** A homepage heavier than this could still beat the current top cut from the next bracket. */
export const MAX_HOMEPAGE_BYTES = 20_000_000;
export const CANDIDATE_LIMIT = 50;
/** Each list re-measures this many leaders three times and publishes the stable top 50. */
export const REPEAT_POOL = 100;
export const PROBE_PASSES = 3;
/** (max − min) / median above this keeps a page out of the published top 50. */
export const UNSTABLE_SPREAD = 0.2;
const PROBE_MS = 20_000;
const REASON_ORDER = ["tld:", "place:", "lang:", "postal:", "address:"];

/**
 * Hostname labels that mark a Québec place. A label, or a hyphen piece of one, must equal the token.
 * This is a scope rule, not an ownership guess.
 */
export const PLACE_LABELS = ["quebec", "montreal", "gatineau", "laval", "sherbrooke", "longueuil", "levis", "saguenay"];

export const CRUX_RELEASE_URL =
  "https://raw.githubusercontent.com/InternetHealthReport/crux-top-lists-country/main/latest.txt";
export const CRUX_COUNTRY_BASE =
  "https://raw.githubusercontent.com/InternetHealthReport/crux-top-lists-country/main/data/country/ca";
export const REGISTER_FILES = [
  "https://d4bf66bykfyaf.cloudfront.net/corporations-active-cbca-en.csv",
  "https://d4bf66bykfyaf.cloudfront.net/corporations-active-non-cbca-en.csv",
];
const REGISTER_CREDIT = "Corporations Canada federal open data, Open Government Licence – Canada";

const measured = (value, source) => labelled(value, "measured", source);
const modelled = (value, source) => labelled(value, "modelled", source);
const assumed = (value, source) => labelled(value, "assumed", source);

export function previousMonth(releaseDate) {
  const [year, month] = releaseDate.trim().slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(yyyymm) {
  return `${yyyymm.slice(0, 4)}-${yyyymm.slice(4)}`;
}

/** Arithmetic centre of the bracket (previous top, this top]. The top bracket starts at 1. */
export function bracketCentral(rank) {
  let lower = 0;
  for (const bracket of RANK_BRACKETS) {
    if (rank <= bracket) return Math.round((lower + bracket) / 2);
    lower = bracket;
  }
  return rank;
}

/** Central visit estimate for a CrUX bracket, using the same anchor as the public model. */
export function bracketVisits(rank) {
  const visits = visitsPerMonth(bracketCentral(rank));
  return visits == null ? null : Math.round(visits);
}

export function bracketCanBeat(rank, floorImpact, maxBytes = MAX_HOMEPAGE_BYTES) {
  if (!(floorImpact > 0)) return true;
  return bracketVisits(rank) * maxBytes > floorImpact;
}

export function normalizeName(name) {
  return String(name)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fold(text) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

export function scopeOf(origin, allowlist) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const canonical = url.origin.toLowerCase();
  if (allowlist.has(canonical)) return "allowlist";
  const host = url.hostname.toLowerCase();
  if (host.endsWith(".ca") || host.endsWith(".quebec")) return "tld";
  const labels = fold(host).split(".");
  for (const label of labels) {
    for (const part of label.split("-")) {
      if (PLACE_LABELS.includes(part)) return "place";
    }
  }
  return null;
}

function reasonRank(reason) {
  const index = REASON_ORDER.findIndex((prefix) => reason.startsWith(prefix));
  return index === -1 ? REASON_ORDER.length : index;
}

/** Hostname signals only. `.qc.ca` and `.quebec` are Québec. A place label must equal the token. */
export function hostnameQuebecSignals(origin) {
  const host = new URL(origin).hostname.toLowerCase();
  const reasons = [];
  if (host.endsWith(".qc.ca")) reasons.push("tld:qc.ca");
  else if (host.endsWith(".quebec")) reasons.push("tld:quebec");
  const labels = fold(host).split(".");
  const placeLabels = host.endsWith(".quebec") ? labels.slice(0, -1) : labels;
  for (const label of placeLabels) {
    for (const part of label.split("-")) {
      if (PLACE_LABELS.includes(part)) reasons.push(`place:${part}`);
    }
  }
  return [...new Set(reasons)];
}

function htmlLang(html) {
  const match = /<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i.exec(String(html));
  return match ? match[1].trim().toLowerCase() : "";
}

function postalReason(text) {
  const match = /\b([HGJ]\d[A-Z])\s?(\d[A-Z]\d)\b/i.exec(String(text));
  return match ? `postal:${match[1].toUpperCase()} ${match[2].toUpperCase()}` : null;
}

function addressRegionQc(value) {
  const region = fold(String(value || ""));
  return region === "qc" || region === "quebec";
}

function walkAddress(node, found, depth) {
  if (!node || depth > 8) return;
  if (Array.isArray(node)) {
    for (const item of node) walkAddress(item, found, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  if (addressRegionQc(node.addressRegion)) found.address = true;
  const postal = postalReason(node.postalCode || "");
  if (postal) found.postal = postal;
  for (const value of Object.values(node)) {
    if (value && typeof value === "object") walkAddress(value, found, depth + 1);
  }
}

/**
 * Page signals, and only these: html lang fr or fr-CA, an H/G/J postal code,
 * or a QC address region. `fr-FR` and other provinces are not Québec.
 */
export function pageQuebecSignals(html) {
  const text = String(html || "");
  const reasons = [];
  const lang = htmlLang(text);
  if (lang === "fr") reasons.push("lang:fr");
  else if (lang.startsWith("fr-ca")) reasons.push("lang:fr-CA");
  const found = { address: false, postal: null };
  const blocks = text.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const block of blocks) {
    try {
      walkAddress(JSON.parse(block[1]), found, 0);
    } catch {
      continue;
    }
  }
  const postal = found.postal || postalReason(text);
  if (postal) reasons.push(postal);
  if (found.address || textAddressQc(text)) reasons.push("address:QC");
  return reasons;
}

/** A QC address, not a province abbreviation in a list or a region attribute. */
function textAddressQc(text) {
  const postal = "[HGJ]\\d[A-Z]\\s?\\d[A-Z]\\d";
  if (new RegExp(`\\bQC\\b[\\s,]{0,8}${postal}\\b`, "i").test(text)) return true;
  if (new RegExp(`\\b${postal}\\b[\\s,]{0,8}QC\\b`, "i").test(text)) return true;
  return /[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.'’-]{2,}\s*,\s+QC\b/.test(text);
}

/** Québec when any documented signal matches. Otherwise a remaining `.ca` origin is Canada. */
export function classifyOrigin(origin, html) {
  const reasons = [...hostnameQuebecSignals(origin), ...pageQuebecSignals(html)];
  const unique = [...new Set(reasons)].sort((a, b) => reasonRank(a) - reasonRank(b) || a.localeCompare(b));
  if (unique.length) return { list: "quebec", reason: unique.join(" ") };
  const host = new URL(origin).hostname.toLowerCase();
  if (host.endsWith(".ca")) return { list: "canada", reason: "tld:ca" };
  return null;
}

export function forEachCsvRow(text, onRow) {
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (char === "\n") {
      row.push(field);
      onRow(row);
      row = [];
      field = "";
      continue;
    }
    if (char !== "\r") field += char;
  }
  if (field || row.length) {
    row.push(field);
    onRow(row);
  }
}

function typesOf(node) {
  const value = node["@type"];
  if (Array.isArray(value)) return value.map(String);
  return value ? [String(value)] : [];
}

function isOrganization(node) {
  return typesOf(node).some((type) => type === "Corporation" || type.endsWith("Organization"));
}

/** Legal names and corporation numbers the page itself states. Brand names are ignored. */
export function extractClaims(html) {
  const legalNames = [];
  const corporationNumbers = [];
  const blocks = String(html).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const block of blocks) {
    let data;
    try {
      data = JSON.parse(block[1]);
    } catch {
      continue;
    }
    walkClaims(data, legalNames, corporationNumbers, 0);
  }
  return { legalNames, corporationNumbers };
}

function walkClaims(node, legalNames, corporationNumbers, depth) {
  if (!node || depth > 8) return;
  if (Array.isArray(node)) {
    for (const item of node) walkClaims(item, legalNames, corporationNumbers, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  if (isOrganization(node) && typeof node.legalName === "string" && node.legalName.trim()) {
    legalNames.push(node.legalName.trim());
  }
  const identifier = node.identifier;
  if (identifier && typeof identifier === "object") {
    const label = `${identifier.propertyID || ""} ${identifier.name || ""}`;
    const digits = String(identifier.value ?? "").replace(/\D/g, "");
    if (/corporation/i.test(label) && digits) corporationNumbers.push(digits);
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === "object") walkClaims(value, legalNames, corporationNumbers, depth + 1);
  }
}

/**
 * Exact match only. Zero hits or two corporations is unresolved.
 * @returns {{ name: string, corporationNumber: string } | null}
 */
export function resolveOrganization(claims, indexes) {
  const ids = new Set();
  let name = null;
  for (const corporationNumber of claims.corporationNumbers) {
    const hit = indexes.byId.get(corporationNumber);
    if (!hit) continue;
    ids.add(hit.id);
    name = hit.name;
  }
  for (const legalName of claims.legalNames) {
    const hits = indexes.byName.get(normalizeName(legalName)) || [];
    for (const hit of hits) {
      ids.add(hit.id);
      name = hit.name;
    }
  }
  if (ids.size !== 1) return null;
  return { name, corporationNumber: [...ids][0] };
}

export function findCorporations(csvText, wantedNames, wantedIds) {
  const byName = new Map();
  const byId = new Map();
  let header = null;
  forEachCsvRow(csvText, (row) => {
    if (!header) {
      header = row;
      return;
    }
    const column = (name) => row[header.indexOf(name)] || "";
    if (column("Status").toLowerCase() !== "active") return;
    const id = column("Corporation number").replace(/\D/g, "");
    if (!id) return;
    const display = column("Corporate name - form 1") || column("Corporate name - form 2");
    if (wantedIds.has(id)) byId.set(id, { id, name: display });
    for (const form of [column("Corporate name - form 1"), column("Corporate name - form 2")]) {
      const key = normalizeName(form);
      if (!key || !wantedNames.has(key)) continue;
      const list = byName.get(key) || [];
      if (!list.some((item) => item.id === id)) list.push({ id, name: display });
      byName.set(key, list);
    }
  });
  return { byName, byId };
}

export function impactOf(visits, bytes) {
  return visits * bytes;
}

function compareScored(a, b) {
  return b.impact - a.impact || a.rank - b.rank || a.origin.localeCompare(b.origin);
}

const REASON_SOURCE =
  "Québec when the host is .qc.ca or .quebec, a hostname label is a Québec place, the homepage html lang is fr or fr-CA, or the homepage or JSON-LD has a QC address or an H/G/J postal code. Canada is the rest of .ca. Nothing else is inferred.";

function labelCandidate(candidate, sources) {
  return {
    origin: measured(candidate.origin, sources.crux),
    rank: measured(candidate.rank, sources.crux),
    visitsPerMonth: modelled(candidate.visits, sources.visits),
    bytes: measured(candidate.bytes, sources.bytes),
    impact: modelled(candidate.impact, `${sources.visits}, × median homepage bytes`),
    yearlyKwh: modelled(candidate.yearlyKwh, sources.energy),
    yearlyTonnes: modelled(candidate.yearlyTonnes, sources.energy),
    organization: candidate.organization
      ? measured(candidate.organization, sources.org)
      : assumed("unknown", sources.org),
    corporationNumber: candidate.corporationNumber
      ? measured(candidate.corporationNumber, sources.org)
      : assumed("unknown", sources.org),
    reason: measured(candidate.reason, REASON_SOURCE),
    passes: measured(candidate.passes, sources.bytes),
    spread: measured(candidate.spread, `(max − min) / median across the passes. Unstable above ${UNSTABLE_SPREAD}.`),
    unstable: measured(
      candidate.unstable,
      `(max − min) / median across the passes. Unstable above ${UNSTABLE_SPREAD}.`,
    ),
  };
}

export function buildDocument({ month, cruxFile, generatedOn, counts, quebec, canada }) {
  const cruxSource = `Chrome UX Report country CA dataset ${month}, ${cruxFile}`;
  const sources = {
    crux: cruxSource,
    visits: `Central rank of the CrUX bracket, then ${ANCHOR_VISITS_PER_MONTH} × ${ANCHOR_RANK} / central rank visits a month`,
    bytes: `Median of ${PROBE_PASSES} homepage loads as PlumeBot, each stopped at the load event, no scroll and no network throttle. Not PLv1.`,
    energy:
      "CO2.js 0.19.0 Sustainable Web Design v4, device on the Québec grid, data centre and network on the global grid, × bracket visits. Modelled.",
    org: `${REGISTER_CREDIT}. Exact legalName or corporation number only; otherwise unknown.`,
  };
  return {
    month: measured(monthLabel(month), cruxSource),
    country: measured("CA", cruxSource),
    generatedOn: measured(generatedOn, "Discovery run, UTC date"),
    cruxFile: measured(cruxFile, cruxSource),
    register: measured(REGISTER_FILES.join(" "), sources.org),
    counts: {
      cruxOrigins: measured(counts.cruxOrigins, "Rows in the CrUX country file"),
      eligible: measured(counts.eligible, "Origins in scope and not already in data/sites.json"),
      alreadyMeasured: measured(counts.alreadyMeasured, "In-scope origins already listed in data/sites.json"),
      probed: measured(counts.probed, "Homepage loads, including the repeat passes"),
      scored: measured(counts.scored, "Origins with a usable median"),
      skippedRobots: measured(counts.skippedRobots, "robots.txt disallows the homepage"),
      skippedUnusable: measured(
        counts.skippedUnusable,
        "Navigation failed, a challenge page, or under the minimum page size",
      ),
      unstable: measured(
        counts.unstable,
        `Passes disagree by more than ${UNSTABLE_SPREAD} and are left out of the top 50`,
      ),
      resolved: measured(counts.resolved, "Candidates with one exact Corporations Canada match"),
    },
    quebec: quebec.map((candidate) => labelCandidate(candidate, sources)),
    canada: canada.map((candidate) => labelCandidate(candidate, sources)),
  };
}

function grouped(value) {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function table(candidates) {
  const lines = [
    "| # | Origin | Rank | Bytes | Impact | t CO₂/year | Reason | Organization |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  candidates.forEach((candidate, index) => {
    lines.push(
      `| ${index + 1} | ${candidate.origin.value} | ${candidate.rank.value} | ${candidate.bytes.value} | ${candidate.impact.value} | ${sigfigs(candidate.yearlyTonnes.value)} | ${candidate.reason.value} | ${candidate.organization.value} |`,
    );
  });
  return lines;
}

export function renderSummary(doc) {
  const lines = [
    `# Discovery candidates ${doc.month.value}`,
    "",
    `Chrome UX Report, country CA, dataset ${doc.month.value.replace("-", "")}. File: ${doc.cruxFile.value}.`,
    "Expansion order is Québec, then Canada, then the world. This file has the first two lists. An origin is Québec only for a documented signal: `.qc.ca` or `.quebec`, a Québec place label in the hostname, homepage `html lang` of `fr` or `fr-CA`, or a QC address or an H, G, or J postal code in the homepage or JSON-LD. Canada is every other `.ca` origin. Origins already in `data/sites.json` are left out.",
    `Anchor assumption, once: the public model treats rank ${ANCHOR_RANK} as ${grouped(ANCHOR_VISITS_PER_MONTH)} visits a month. Discovery uses the centre of that bracket, so a top-${ANCHOR_RANK} origin is ${grouped(bracketVisits(ANCHOR_RANK))} visits a month, and a coarser bracket uses the same anchor at its own centre. The modelled score is that visit estimate times the median of ${PROBE_PASSES} homepage loads. Yearly CO₂ in the tables is shown to 2 significant figures. The JSON keeps the full value.`,
    `Each load is PlumeBot, stopped at the load event, with robots.txt respected and no scroll. A page whose passes disagree by more than ${UNSTABLE_SPREAD * 100}% is unstable and stays out of the top ${CANDIDATE_LIMIT}. Hosting is not known, so CO₂ uses the global grid for the data centre.`,
    "The organization is the current federal name only when the homepage states a `legalName` or a corporation number that matches exactly one active Corporations Canada record. Anything else is unknown.",
    "",
    `Eligible ${doc.counts.eligible.value}, loads ${doc.counts.probed.value}, scored ${doc.counts.scored.value}, robots skips ${doc.counts.skippedRobots.value}, unusable ${doc.counts.skippedUnusable.value}, unstable ${doc.counts.unstable.value}, resolved ${doc.counts.resolved.value}.`,
    "",
    "## Québec",
    "",
    ...table(doc.quebec),
    "",
    "## Canada",
    "",
    ...table(doc.canada),
    "",
  ];
  return lines.join("\n");
}

function energyFor(bytes, visits) {
  const page = assessPage(bytes, "unknown");
  return {
    yearlyKwh: Math.round(page.operationalKwh * visits * 12),
    yearlyTonnes: Math.round((page.regionalGrams * visits * 12) / 1e3) / 1e3,
  };
}

async function readCruxRows(source) {
  let compressed = source;
  if (typeof source === "string") {
    const response = await fetch(source);
    if (!response.ok) throw new Error(`CrUX download failed (${response.status})`);
    compressed = await response.arrayBuffer();
  }
  const input = Readable.from(Buffer.from(compressed));
  const chunks = [];
  for await (const chunk of input.pipe(createGunzip())) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  let cruxOrigins = 0;
  const rows = [];
  let header = true;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    if (header) {
      header = false;
      continue;
    }
    const comma = line.lastIndexOf(",");
    if (comma < 1) continue;
    cruxOrigins += 1;
    const origin = line.slice(0, comma).replaceAll('"', "").trim();
    const rank = Number(line.slice(comma + 1));
    if (origin && rank) rows.push({ origin, rank });
  }
  return { cruxOrigins, rows };
}

async function probeHomepage(browser, origin, userAgent) {
  const page = await browser.newPage();
  try {
    await page.setUserAgent(userAgent);
    await page.setViewport(PROFILES.desktop);
    const client = await page.createCDPSession();
    const ledger = new RequestLedger();
    await client.send("Network.enable");
    await client.send("Network.setCacheDisabled", { cacheDisabled: true });
    ledger.attach(client, Date.now);
    let navigationError = null;
    await page.goto(`${origin}/`, { waitUntil: "load", timeout: PROBE_MS }).catch((error) => {
      navigationError = String(error.message || error);
    });
    ledger.close();
    const bytes = ledger.snapshot().total;
    const shape = await page
      .evaluate(() => ({
        html: document.documentElement.outerHTML.slice(0, 500_000),
        linkCount: document.querySelectorAll("a[href]").length,
        textLength: (document.body?.innerText || "").trim().length,
      }))
      .catch(() => ({ html: "", linkCount: 0, textLength: 0 }));
    const headers = ledger.documentHeaders || {};
    const botWall = classifyBotWall({ ...shape, headers });
    const claims = extractClaims(shape.html);
    if (navigationError || botWall || bytes < MIN_PAGE_BYTES) {
      return { ok: false, reason: botWall || navigationError || "small", bytes, claims, html: shape.html };
    }
    return { ok: true, bytes, claims, html: shape.html };
  } finally {
    await page.close().catch(() => {});
  }
}

async function mapPool(items, limit, task) {
  const out = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await task(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

function arg(name, fallback) {
  const hit = process.argv.find((item) => item.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

function applyBytes(candidate, samples, passes) {
  const bytes = Math.round(median(samples));
  const disagreement = spread(samples);
  const visits = bracketVisits(candidate.rank);
  const energy = energyFor(bytes, visits);
  const unstable = passes > 1 && (samples.length < 2 || (disagreement != null && disagreement > UNSTABLE_SPREAD));
  return {
    ...candidate,
    visits,
    bytes,
    passes: samples.length,
    spread: disagreement ?? 0,
    unstable,
    impact: impactOf(visits, bytes),
    ...energy,
  };
}

function publish(list, limit) {
  return list.filter((candidate) => !candidate.unstable).slice(0, limit);
}

export async function discover(options) {
  const limit = options.limit ?? CANDIDATE_LIMIT;
  const pool = options.pool ?? REPEAT_POOL;
  const passes = options.passes ?? PROBE_PASSES;
  const allowlist = new Set((options.allowlist ?? []).map((origin) => new URL(origin).origin.toLowerCase()));
  const measuredOrigins = new Set((options.sites ?? []).map((site) => new URL(site.origin).origin.toLowerCase()));
  const { cruxOrigins, rows } = await options.readRows();
  const grouped = new Map();
  let eligible = 0;
  let alreadyMeasured = 0;
  for (const row of rows) {
    let origin;
    try {
      origin = new URL(row.origin).origin.toLowerCase();
    } catch {
      continue;
    }
    const scope = scopeOf(origin, allowlist);
    if (!scope) continue;
    if (measuredOrigins.has(origin)) {
      alreadyMeasured += 1;
      continue;
    }
    eligible += 1;
    const list = grouped.get(row.rank) || [];
    list.push({ origin, rank: row.rank });
    grouped.set(row.rank, list);
  }
  const lists = { quebec: [], canada: [] };
  const counts = {
    cruxOrigins,
    eligible,
    alreadyMeasured,
    probed: 0,
    scored: 0,
    skippedRobots: 0,
    skippedUnusable: 0,
    unstable: 0,
    resolved: 0,
  };
  const claimsByOrigin = new Map();
  async function oneProbe(origin) {
    const robots = await options.robots(origin);
    if (!robots) {
      counts.skippedRobots += 1;
      options.log?.(`${origin} skip robots`);
      return null;
    }
    counts.probed += 1;
    const result = await options.probe(origin);
    if (!result?.ok) {
      counts.skippedUnusable += 1;
      options.log?.(`${origin} skip ${result?.reason || "unusable"}`);
      return null;
    }
    return result;
  }
  for (const rank of [...grouped.keys()].sort((a, b) => a - b)) {
    const floors = ["quebec", "canada"].map((name) => (lists[name].length >= pool ? lists[name][pool - 1].impact : 0));
    const bothFull = lists.quebec.length >= pool && lists.canada.length >= pool;
    if (bothFull && floors.every((floor) => !bracketCanBeat(rank, floor, options.maxBytes))) break;
    options.log?.(`bracket ${rank} (${grouped.get(rank).length} origins)`);
    await mapPool(grouped.get(rank), options.concurrency ?? 4, async (candidate) => {
      const result = await oneProbe(candidate.origin);
      if (!result) return;
      const placed = classifyOrigin(candidate.origin, result.html || "");
      if (!placed) return;
      claimsByOrigin.set(candidate.origin, result.claims || { legalNames: [], corporationNumbers: [] });
      lists[placed.list].push(
        applyBytes({ ...candidate, reason: placed.reason, samples: [result.bytes] }, [result.bytes], 1),
      );
      counts.scored += 1;
      options.log?.(`${candidate.origin} ${placed.list} ${result.bytes} ${placed.reason}`);
    });
    lists.quebec.sort(compareScored);
    lists.canada.sort(compareScored);
  }
  for (const name of ["quebec", "canada"]) {
    const leaders = lists[name].slice(0, pool);
    if (passes > 1) {
      await mapPool(leaders, options.concurrency ?? 4, async (candidate) => {
        const samples = [...candidate.samples];
        for (let pass = samples.length; pass < passes; pass += 1) {
          const result = await oneProbe(candidate.origin);
          if (result) samples.push(result.bytes);
        }
        Object.assign(candidate, applyBytes(candidate, samples, passes));
        options.log?.(`${candidate.origin} median ${candidate.bytes} spread ${candidate.spread.toFixed(3)}`);
      });
    }
    lists[name] = leaders.sort(compareScored);
  }
  const quebec = publish(lists.quebec, limit);
  const canada = publish(lists.canada, limit);
  counts.unstable = [...lists.quebec, ...lists.canada].filter((candidate) => candidate.unstable).length;
  const published = [...quebec, ...canada];
  const wantedNames = new Set();
  const wantedIds = new Set();
  for (const candidate of published) {
    const claims = claimsByOrigin.get(candidate.origin) || { legalNames: [], corporationNumbers: [] };
    for (const legalName of claims.legalNames) wantedNames.add(normalizeName(legalName));
    for (const corporationNumber of claims.corporationNumbers) wantedIds.add(corporationNumber);
  }
  const indexes = await options.register(wantedNames, wantedIds);
  for (const candidate of published) {
    const claims = claimsByOrigin.get(candidate.origin) || { legalNames: [], corporationNumbers: [] };
    const resolved = resolveOrganization(claims, indexes);
    if (!resolved) continue;
    candidate.organization = resolved.name;
    candidate.corporationNumber = resolved.corporationNumber;
    counts.resolved += 1;
  }
  const generatedOn = options.now.toISOString().slice(0, 10);
  return buildDocument({
    month: options.month,
    cruxFile: options.cruxFile,
    generatedOn,
    counts,
    quebec,
    canada,
  });
}

async function latestCruxMonth() {
  const release = (await (await fetch(CRUX_RELEASE_URL)).text()).trim();
  let month = previousMonth(release);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const url = `${CRUX_COUNTRY_BASE}/${month}.csv.gz`;
    const head = await fetch(url, { method: "HEAD" });
    if (head.ok) return { month, url, release };
    const year = Number(month.slice(0, 4));
    const part = Number(month.slice(4));
    const date = new Date(Date.UTC(year, part - 2, 1));
    month = `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  throw new Error(`No CrUX country file near release ${release}`);
}

async function main() {
  const cruxPath = arg("crux", "");
  const located = cruxPath ? null : await latestCruxMonth();
  const month = arg("month", located?.month || "");
  if (!/^\d{6}$/.test(month)) throw new Error("Pass --month=YYYYMM or let the script read the latest CrUX release");
  const cruxFile = `${CRUX_COUNTRY_BASE}/${month}.csv.gz`;
  const sites = JSON.parse(readFileSync(new URL("../data/sites.json", import.meta.url), "utf8"));
  const allowlist = JSON.parse(
    readFileSync(new URL("../data/discovery/allowlist.json", import.meta.url), "utf8"),
  ).origins;
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    headless: true,
    args: CHROME_FLAGS,
  });
  try {
    const userAgent = userAgentFor("desktop", "plumebot", await browser.version());
    const robotsCache = new Map();
    const doc = await discover({
      month,
      cruxFile,
      now: new Date(),
      limit: Number(arg("limit", String(CANDIDATE_LIMIT))),
      maxBytes: Number(arg("max-bytes", String(MAX_HOMEPAGE_BYTES))),
      concurrency: Number(arg("concurrency", "4")),
      log: (line) => console.log(line),
      sites,
      allowlist,
      readRows: async () => {
        if (cruxPath) {
          const { readFile } = await import("node:fs/promises");
          return readCruxRows(await readFile(cruxPath));
        }
        return readCruxRows(cruxFile);
      },
      robots: async (origin) => {
        if (robotsCache.has(origin)) return robotsCache.get(origin);
        const robots = await fetchRobots(origin, userAgent);
        const allowed = isAllowed(robots.groups, userAgent, `${origin}/`);
        robotsCache.set(origin, allowed);
        return allowed;
      },
      probe: (origin) => probeHomepage(browser, origin, userAgent),
      register: async (wantedNames, wantedIds) => {
        const indexes = { byName: new Map(), byId: new Map() };
        if (!wantedNames.size && !wantedIds.size) return indexes;
        for (const url of REGISTER_FILES) {
          const text = await (await fetch(url)).text();
          const found = findCorporations(text, wantedNames, wantedIds);
          for (const [key, value] of found.byName)
            indexes.byName.set(key, (indexes.byName.get(key) || []).concat(value));
          for (const [key, value] of found.byId) indexes.byId.set(key, value);
        }
        return indexes;
      },
    });
    const directory = new URL("../data/discovery/", import.meta.url);
    mkdirSync(directory, { recursive: true });
    const stem = `candidates-${doc.month.value}`;
    writeFileSync(new URL(`${stem}.json`, directory), `${JSON.stringify(doc, null, 2)}\n`);
    writeFileSync(new URL(`${stem}.md`, directory), renderSummary(doc));
    console.log(`wrote data/discovery/${stem}.json (québec ${doc.quebec.length}, canada ${doc.canada.length})`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
