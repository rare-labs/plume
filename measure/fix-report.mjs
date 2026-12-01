import { fileURLToPath } from "node:url";
import {
  AVOIDABLE_AUDITS,
  LIGHTHOUSE_VERSION,
  pageFromLighthouse,
  sigfigs,
  totalsAgree,
  yearlyImpact,
} from "./avoidable.mjs";
import { median } from "./model.mjs";

/**
 * A fix report for one measured page. The ranking is deterministic.
 * A Grok narration is added only when PLUME_FIX_LLM is set, and it cannot change the numbers.
 */

export const DEFAULT_GROK_MODEL = "grok-4";
export const GROK_CHAT_URL = "https://api.x.ai/v1/chat/completions";
/** `--measure` loads the page this many times and keeps the per-resource median. */
export const MEASURE_PASSES = 3;

/** Lighthouse 12.8.2 audits that name a resource and a wastedBytes figure. Cache is not a first-visit saving. */
export const FIX_AUDITS = [
  { id: "unused-javascript", kind: "unused-js", firstVisit: true },
  { id: "unused-css-rules", kind: "unused-css", firstVisit: true },
  { id: "modern-image-formats", kind: "image-format", firstVisit: true },
  { id: "uses-optimized-images", kind: "image-encoding", firstVisit: true },
  { id: "uses-responsive-images", kind: "image-size", firstVisit: true },
  { id: "offscreen-images", kind: "image-offscreen", firstVisit: true },
  { id: "efficient-animated-content", kind: "image-animation", firstVisit: true },
  { id: "uses-text-compression", kind: "compression", firstVisit: true },
  { id: "duplicated-javascript", kind: "duplicate-js", firstVisit: true },
  { id: "legacy-javascript", kind: "legacy-js", firstVisit: true },
  { id: "uses-long-cache-ttl", kind: "caching", firstVisit: false },
];

const ATTRIBUTION =
  "CO2.js 0.19.0 Sustainable Web Design v4 applied to the measured first-visit wasted bytes and the visit scenario. " +
  "The kilowatt-hours are attributional: they share a network's past energy across the data it carried. " +
  "They are not a claim that removing these bytes saves that much electricity " +
  "(Mytton, Lundén and Malmodin, 2024, Journal of Industrial Ecology, https://doi.org/10.1111/jiec.13512).";

const round = (value) => (Number.isFinite(value) ? Math.round(value) : null);

function evidence(value, status, source) {
  return { value, status, source };
}

function auditSource(auditId, url) {
  return `Lighthouse ${LIGHTHOUSE_VERSION} ${auditId} wastedBytes for ${url}, desktop, PlumeBot, DevTools network aligned with PLv1`;
}

function bytesOf(item, key) {
  const value = item?.[key];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** Query names that change between loads and do not identify the resource. */
const VOLATILE_QUERY = new Set(["gtm", "cb", "_", "ts", "timestamp", "bust", "cachebust"]);

function isHashToken(value) {
  return /^[a-f0-9]{8,}$/i.test(value);
}

function isTimestamp(value) {
  if (/^\d{13}$/.test(value)) return true;
  if (/^\d+(?:\.\d+)?e[+-]\d+$/i.test(value)) return true;
  if (/^\d{10}$/.test(value)) {
    const seconds = Number(value);
    return seconds >= 1_000_000_000 && seconds <= 2_000_000_000;
  }
  return false;
}

/**
 * One identity for a resource across passes. Drops `gtm`, `cb`, `_`, a `v` value that is a hex hash,
 * and timestamp query values. `id` and a dotted version such as `v=2.9.441` stay.
 */
export function normalizeResourceUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return url;
  const kept = [];
  for (const [key, value] of parsed.searchParams) {
    const name = key.toLowerCase();
    if (VOLATILE_QUERY.has(name)) continue;
    if (name === "v" && isHashToken(value)) continue;
    if (name !== "id" && isTimestamp(value)) continue;
    kept.push([key, value]);
  }
  kept.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  parsed.search = "";
  for (const [key, value] of kept) parsed.searchParams.append(key, value);
  return parsed.toString();
}

/** Same normalized URL inside one audit is one resource. The larger byte figure is kept. */
function collapseItems(items) {
  const byUrl = new Map();
  for (const item of items ?? []) {
    if (!item || typeof item.url !== "string" || !item.url) continue;
    const url = normalizeResourceUrl(item.url);
    const current = byUrl.get(url);
    if (!current) {
      byUrl.set(url, { ...item, url });
      continue;
    }
    const wasted = bytesOf(item, "wastedBytes");
    const currentWasted = bytesOf(current, "wastedBytes");
    if (wasted != null && (currentWasted == null || wasted > currentWasted)) current.wastedBytes = item.wastedBytes;
    const total = bytesOf(item, "totalBytes");
    const currentTotal = bytesOf(current, "totalBytes");
    if (total != null && (currentTotal == null || total > currentTotal)) current.totalBytes = item.totalBytes;
    if (Number.isInteger(item.passes)) {
      current.passes = Number.isInteger(current.passes) ? Math.max(current.passes, item.passes) : item.passes;
    }
  }
  return [...byUrl.values()];
}

/** Top-level audit items only. Nested sub-items are a breakdown of the same response and are not added. */
export function findingsFromAudit(auditId, audit, pageUrl) {
  const spec = FIX_AUDITS.find((entry) => entry.id === auditId);
  if (!spec) return [];
  const items = collapseItems(audit?.details?.items);
  const findings = [];
  for (const item of items) {
    if (!item || typeof item !== "object" || typeof item.url !== "string" || !item.url) continue;
    const wasted = bytesOf(item, "wastedBytes");
    if (wasted == null) continue;
    const firstVisit = spec.firstVisit;
    const source = firstVisit
      ? auditSource(auditId, item.url)
      : `Lighthouse ${LIGHTHOUSE_VERSION} uses-long-cache-ttl for ${item.url}. ` +
        "wastedBytes is the transfer size times one minus the cache-hit probability. " +
        "It is not bytes missing from this first visit, and it is not included in the modelled impact.";
    const passes = Number.isInteger(item.passes) ? item.passes : null;
    const medianNote =
      passes == null
        ? ""
        : ` Median of the ${passes} ${passes === 1 ? "pass" : "passes"} that contained this resource.`;
    findings.push({
      audit: auditId,
      kind: spec.kind,
      firstVisit,
      url: item.url,
      pageUrl,
      passes,
      bytes: evidence(round(wasted), firstVisit ? "measured" : "modelled", source + medianNote),
      totalBytes: bytesOf(item, "totalBytes") == null ? null : round(bytesOf(item, "totalBytes")),
    });
  }
  return findings;
}

export function largestResources(audit, limit = 10) {
  const items = collapseItems(audit?.details?.items);
  return items
    .filter((item) => item && typeof item.url === "string" && bytesOf(item, "totalBytes") != null)
    .map((item) => ({
      url: item.url,
      passes: Number.isInteger(item.passes) ? item.passes : null,
      totalBytes: evidence(
        round(item.totalBytes),
        "measured",
        `Lighthouse ${LIGHTHOUSE_VERSION} total-byte-weight transfer size for ${item.url}, desktop, PlumeBot`,
      ),
    }))
    .sort((a, b) => b.totalBytes.value - a.totalBytes.value || a.url.localeCompare(b.url))
    .slice(0, limit);
}

function byBytes(a, b) {
  return b.bytes.value - a.bytes.value || a.audit.localeCompare(b.audit) || a.url.localeCompare(b.url);
}

/** Largest wastedBytes for each URL. Overlapping audits of one response count once. */
export function dedupeByUrl(fixes) {
  const byUrl = new Map();
  for (const item of fixes) {
    const current = byUrl.get(item.url);
    if (current == null || item.bytes.value > current) byUrl.set(item.url, item.bytes.value);
  }
  let sum = 0;
  for (const value of byUrl.values()) sum += value;
  return sum;
}

function seenInPass(items) {
  const inPass = new Map();
  for (const item of items ?? []) {
    if (!item || typeof item.url !== "string" || !item.url) continue;
    const url = normalizeResourceUrl(item.url);
    const slot = inPass.get(url) ?? { wasted: null, total: null };
    const wasted = bytesOf(item, "wastedBytes");
    const total = bytesOf(item, "totalBytes");
    if (wasted != null) slot.wasted = slot.wasted == null ? wasted : Math.max(slot.wasted, wasted);
    if (total != null) slot.total = slot.total == null ? total : Math.max(slot.total, total);
    inPass.set(url, slot);
  }
  return inPass;
}

/**
 * Median wastedBytes and transfer size for each resource, across Lighthouse passes.
 * `passes` on each item is how many passes contained that URL. A median of one observation is that observation.
 */
export function combinePassAudits(passes) {
  const list = passes ?? [];
  const ids = [...FIX_AUDITS.map((entry) => entry.id), "total-byte-weight"];
  const audits = {};
  for (const id of ids) {
    const byUrl = new Map();
    for (const pass of list) {
      for (const [url, slot] of seenInPass(pass?.[id]?.details?.items)) {
        const acc = byUrl.get(url) ?? { wasted: [], total: [] };
        if (slot.wasted != null) acc.wasted.push(slot.wasted);
        if (slot.total != null) acc.total.push(slot.total);
        byUrl.set(url, acc);
      }
    }
    const items = [];
    for (const [url, acc] of byUrl) {
      const wasted = median(acc.wasted);
      const total = median(acc.total);
      items.push({
        url,
        ...(wasted == null ? {} : { wastedBytes: wasted }),
        ...(total == null ? {} : { totalBytes: total }),
        passes: Math.max(acc.wasted.length, acc.total.length),
      });
    }
    audits[id] = { details: { items } };
  }
  const totals = list
    .map((pass) => pass?.["total-byte-weight"]?.numericValue)
    .filter((value) => typeof value === "number" && Number.isFinite(value));
  audits["total-byte-weight"].numericValue = median(totals);
  return audits;
}

/**
 * One page. `published` is the already published PLv1 context (bytes, rank, hosting) used only for the comparison
 * and the visit scenario. It is not rewritten.
 */
export function buildFixReport({ slug, name, pageUrl, audits, published, passCount = 1 }) {
  const page = pageFromLighthouse({ audits });
  const fixes = [];
  const caching = [];
  for (const spec of FIX_AUDITS) {
    const found = findingsFromAudit(spec.id, audits?.[spec.id], pageUrl);
    (spec.firstVisit ? fixes : caching).push(...found);
  }
  fixes.sort(byBytes);
  caching.sort(byBytes);
  const lineSum = fixes.reduce((sum, item) => sum + item.bytes.value, 0);
  const deduped = dedupeByUrl(fixes);
  // One URL in two audits counts once, at its largest wastedBytes. The result still cannot exceed the page.
  const basis = page.ok ? (page.totalBytes != null ? Math.min(deduped, page.totalBytes) : deduped) : null;
  const hosting = published?.hosting ?? "unknown";
  const rank = published?.rank ?? null;
  const impact = yearlyImpact(basis, rank, hosting);
  const basket = published?.bytesMedian ?? null;
  const home = published?.bytesHome ?? null;
  const comparedWith = home == null ? basket : home;
  const agrees = totalsAgree(page.totalBytes, comparedWith);
  return {
    slug,
    name: name ?? slug,
    pageUrl,
    lighthouse: LIGHTHOUSE_VERSION,
    passCount,
    generatedBy: "deterministic",
    narrative: null,
    page: {
      ok: page.ok,
      wastedBytes: evidence(
        page.wastedBytes,
        page.ok ? "measured" : "assumed",
        `Uncapped sum of top-level wastedBytes on the audits named in METHODS.md (${AVOIDABLE_AUDITS.join(", ")}). Lighthouse ${LIGHTHOUSE_VERSION}. The modelled impact uses the largest figure per resource URL, capped at the page total.`,
      ),
      totalBytes: evidence(
        page.totalBytes,
        page.totalBytes == null ? "assumed" : "measured",
        passCount > 1
          ? `Median of ${passCount} Lighthouse ${LIGHTHOUSE_VERSION} total-byte-weight values for ${pageUrl}`
          : `Lighthouse ${LIGHTHOUSE_VERSION} total-byte-weight for ${pageUrl}`,
      ),
      byAudit: page.byAudit,
      error: page.error,
    },
    fixes,
    caching,
    largest: largestResources(audits?.["total-byte-weight"]),
    overlap: {
      lineItemSum: lineSum,
      dedupedBytes: deduped,
      basisBytes: basis,
      repeatedUrls: [...new Set(fixes.map((item) => item.url))].filter(
        (url) => fixes.filter((item) => item.url === url).length > 1,
      ),
      note:
        "The ranked lines are kept as Lighthouse reported them, so one response can be counted in two audits. " +
        "The deduped basis keeps the largest wastedBytes for each resource URL and drops the smaller ones. " +
        "Caching is not included. When that sum is larger than the page total, the basis is the page total.",
    },
    published: {
      bytesMedian: evidence(basket, basket == null ? "assumed" : "measured", "Published PLv1 desktop basket median"),
      bytesHome: evidence(home, home == null ? "assumed" : "measured", "Published PLv1 desktop homepage median"),
    },
    agreement: {
      reliable: agrees,
      comparedWith: home == null ? "bytesMedian" : "bytesHome",
      note:
        "This run is one page. It does not replace the published avoidable share, which compares basket medians and is withheld when those two medians differ by more than 20%. " +
        (agrees
          ? "This page's Lighthouse total is within 20% of the published PLv1 homepage median."
          : "This page's Lighthouse total and the published PLv1 homepage median differ by more than 20% of that median. Lighthouse does not scroll, and its quiet window is longer than PLv1's."),
    },
    impact: {
      basisBytes: evidence(
        basis,
        page.ok ? "measured" : "assumed",
        "Largest first-visit wastedBytes for each resource URL, caching excluded, capped at the page total.",
      ),
      yearlyKwh: evidence(impact?.kwh ?? null, "modelled", ATTRIBUTION),
      yearlyTonnes: evidence(impact?.tonnes ?? null, "modelled", ATTRIBUTION),
    },
  };
}

export function grokModel(env = process.env) {
  const model = env.PLUME_FIX_MODEL || DEFAULT_GROK_MODEL;
  if (!/^grok(?:[-\w.]*)?$/i.test(model)) {
    throw new Error(`PLUME_FIX_MODEL must name a Grok model, got ${model}`);
  }
  return model;
}

const SYSTEM = [
  "You write a short fix note for one website from a Plume measurement.",
  "Use only the resources, audits, and byte figures in the JSON. Do not invent any.",
  "The yearly kilowatt-hours and tonnes are attributional. Do not say that removing the bytes saves that energy or that much CO2.",
  "Caching figures are not bytes missing from this first visit. Do not add them to the first-visit total.",
  "Write plain sentences. No preamble.",
].join(" ");

/** Calls Grok only when PLUME_FIX_LLM is set. The returned report's numbers are the deterministic ones. */
export async function withGrokNarrative(report, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (!env.PLUME_FIX_LLM) return report;
  const key = env.XAI_API_KEY || env.GROK_API_KEY;
  if (!key) throw new Error("PLUME_FIX_LLM is set but XAI_API_KEY is missing");
  const model = grokModel(env);
  const body = {
    model,
    temperature: 0,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: JSON.stringify(report) },
    ],
  };
  const response = await fetchImpl(GROK_CHAT_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Grok returned HTTP ${response.status}`);
  const payload = await response.json();
  const text = payload?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Error("Grok returned no text");
  return { ...report, narrative: text.trim(), generatedBy: "deterministic+grok" };
}

function kb(bytes) {
  if (bytes == null) return "—";
  return `${Math.round(bytes / 1024).toLocaleString("en-CA")} KiB`;
}

function showUrl(url) {
  return url.length <= 120 ? url : `${url.slice(0, 117)}...`;
}

function seen(item) {
  return item.passes != null && item.passes < 2 ? " · fewer than 2 passes" : "";
}

function row(item) {
  return `| ${item.bytes.value.toLocaleString("en-CA")} | ${kb(item.bytes.value)} | ${item.audit}${seen(item)} | ${showUrl(item.url)} |`;
}

function sigText(value, unit) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${sigfigs(value, 2).toLocaleString("en-CA")} ${unit}`;
}

const NAMED = ["unused-javascript", "unused-css-rules", "modern-image-formats", "uses-long-cache-ttl"];

function missingNamed(report) {
  const present = new Set([...report.fixes, ...report.caching].map((item) => item.audit));
  return NAMED.filter((id) => !present.has(id));
}

function limitedRows(items, limit) {
  const shown = items.slice(0, limit);
  const rest = items.slice(limit);
  const lines = shown.length ? shown.map(row) : ["| — | — | — | none |"];
  if (rest.length) {
    const restBytes = rest.reduce((sum, item) => sum + item.bytes.value, 0);
    lines.push(
      "",
      `${rest.length.toLocaleString("en-CA")} further resources, ${restBytes.toLocaleString("en-CA")} bytes on the same audit, are in the report object and omitted from this table.`,
    );
  }
  return lines;
}

export function renderFixReport(report, { cacheLimit = 12 } = {}) {
  const missing = missingNamed(report);
  const lines = [
    `# Fix report: ${report.name}`,
    "",
    `Page: ${report.pageUrl}`,
    report.passCount > 1
      ? `Lighthouse ${report.lighthouse}, desktop, PlumeBot. Median of ${report.passCount} navigations. An item seen in fewer than 2 passes is marked. This report is not published.`
      : `Lighthouse ${report.lighthouse}, desktop, PlumeBot. One navigation, not a median of passes. This report is not published.`,
    `Lighthouse total: ${report.page.totalBytes.value == null ? "—" : report.page.totalBytes.value.toLocaleString("en-CA")} bytes. Published PLv1 homepage median: ${report.published.bytesHome.value == null ? "—" : report.published.bytesHome.value.toLocaleString("en-CA")} bytes. Published basket median: ${report.published.bytesMedian.value == null ? "—" : report.published.bytesMedian.value.toLocaleString("en-CA")} bytes.`,
    "",
    report.agreement.note,
    ...(missing.length ? ["", `No items above the audit threshold: ${missing.join(", ")}.`] : []),
    "",
    "## First visit, ranked by wasted bytes",
    "",
    "| Bytes | | Audit | Resource |",
    "| ---: | ---: | --- | --- |",
    ...(report.fixes.length ? report.fixes.map(row) : ["| — | — | — | none |"]),
    "",
    `Ranked line sum: ${report.overlap.lineItemSum.toLocaleString("en-CA")} bytes. Deduped basis: ${report.overlap.basisBytes == null ? "—" : report.overlap.basisBytes.toLocaleString("en-CA")} bytes. ${report.overlap.note}`,
    ...(report.overlap.repeatedUrls.length
      ? ["", `Counted in more than one audit: ${report.overlap.repeatedUrls.map(showUrl).join(", ")}.`]
      : []),
    "",
    "## Caching",
    "",
    "A longer cache does not shrink this first visit. These rows stay out of the modelled impact. The figure is transfer size times one minus Lighthouse's cache-hit probability.",
    "",
    "| Bytes | | Audit | Resource |",
    "| ---: | ---: | --- | --- |",
    ...limitedRows(report.caching, cacheLimit),
    "",
    "## Largest resources",
    "",
    "Transfer size on this load. This is weight, not a saving.",
    "",
    "| Bytes | | Resource |",
    "| ---: | ---: | --- |",
    ...(report.largest.length
      ? report.largest.map(
          (item) =>
            `| ${item.totalBytes.value.toLocaleString("en-CA")} | ${kb(item.totalBytes.value)} | ${showUrl(item.url)}${seen(item)} |`,
        )
      : ["| — | — | none |"]),
    "",
    "## Modelled impact",
    "",
    `Basis: ${report.impact.basisBytes.value == null ? "—" : report.impact.basisBytes.value.toLocaleString("en-CA")} bytes. ${report.impact.basisBytes.source}`,
    "",
    `Yearly operational energy: ${sigText(report.impact.yearlyKwh.value, "kWh")}. ${report.impact.yearlyKwh.source}`,
    "",
    `Yearly emissions: ${sigText(report.impact.yearlyTonnes.value, "t")}. Same source. Not a savings claim.`,
    "",
  ];
  if (report.narrative) {
    lines.push("## Note", "", report.narrative, "");
  }
  return lines.join("\n");
}

async function readPublished(slug) {
  const { readFileSync } = await import("node:fs");
  const results = JSON.parse(readFileSync(new URL("../data/public/results.json", import.meta.url), "utf8"));
  const site = results.sites.find((entry) => entry.slug === slug);
  if (!site) throw new Error(`No published site ${slug}`);
  return {
    name: site.name,
    pageUrl: site.url,
    published: {
      bytesMedian: site.bytesMedian?.value ?? null,
      bytesHome: site.bytesHome?.value ?? null,
      rank: site.cruxRank?.value ?? null,
      hosting: site.hosting?.value ?? "unknown",
    },
  };
}

async function measurePasses(url, count) {
  const puppeteer = (await import("puppeteer-core")).default;
  const lighthouse = (await import("lighthouse-audits")).default;
  const { CHROME_FLAGS, RANK_PROFILE, userAgentFor } = await import("./protocol.mjs");
  const { lighthouseSettings } = await import("./avoidable.mjs");
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    headless: true,
    args: CHROME_FLAGS,
  });
  try {
    const chromeVersion = await browser.version();
    const ua = userAgentFor(RANK_PROFILE, "plumebot", chromeVersion);
    const settings = lighthouseSettings(ua);
    settings.onlyAudits = [...settings.onlyAudits, "uses-long-cache-ttl"];
    const port = Number(new URL(browser.wsEndpoint()).port);
    const passes = [];
    for (let index = 0; index < count; index += 1) {
      const result = await lighthouse(
        url,
        { port, logLevel: "error", output: "json" },
        { extends: "lighthouse:default", settings },
      );
      passes.push(result?.lhr?.audits ?? {});
    }
    return passes;
  } finally {
    await browser.close();
  }
}

async function main() {
  const arg = (name) => process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
  const slug = arg("site") || "radio-canada";
  const context = await readPublished(slug);
  const lhrPath = arg("lhr");
  let audits;
  let passCount;
  let pageUrl = arg("url") || context.pageUrl;
  if (lhrPath) {
    const { readFileSync } = await import("node:fs");
    const raw = JSON.parse(readFileSync(lhrPath, "utf8"));
    pageUrl = raw.requestedUrl || raw.lhr?.requestedUrl || pageUrl;
    if (Array.isArray(raw.passes)) {
      audits = combinePassAudits(raw.passes);
      passCount = raw.passes.length;
    } else {
      audits = raw.audits || raw.lhr?.audits;
      passCount = raw.passCount ?? 1;
    }
  } else if (process.argv.includes("--measure")) {
    const passes = await measurePasses(pageUrl, MEASURE_PASSES);
    audits = combinePassAudits(passes);
    passCount = passes.length;
    const save = arg("save");
    if (save) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(save, JSON.stringify({ requestedUrl: pageUrl, passCount, passes }));
    }
  } else {
    throw new Error("Pass --lhr=file.json or --measure");
  }
  const save = arg("save");
  if (save && !process.argv.includes("--measure")) {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(save, JSON.stringify({ requestedUrl: pageUrl, passCount, audits }));
  }
  const report = buildFixReport({
    slug,
    name: context.name,
    pageUrl,
    audits,
    published: context.published,
    passCount,
  });
  const finished = await withGrokNarrative(report);
  process.stdout.write(`${renderFixReport(finished)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error.stack || error.message || error);
    process.exitCode = 1;
  });
}
