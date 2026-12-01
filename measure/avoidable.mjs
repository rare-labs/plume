import { nonSimulatedSettingsOverrides } from "lighthouse-audits/core/config/constants.js";
import { annualFromMedian, median } from "./model.mjs";
import { END_OF_LOAD, MIN_PAGE_BYTES, NETWORK, PROFILES, RANK_PROFILE } from "./protocol.mjs";

/** Lighthouse 13 replaced these audits with insights and dropped the ids. This pass stays on 12.8.2. */
export const LIGHTHOUSE_VERSION = "12.8.2";

export const AVOIDABLE_AUDITS = [
  "unused-javascript",
  "unused-css-rules",
  "modern-image-formats",
  "uses-optimized-images",
  "uses-responsive-images",
  "offscreen-images",
  "efficient-animated-content",
  "uses-text-compression",
  "duplicated-javascript",
  "legacy-javascript",
];

/** Share is withheld when the Lighthouse median and the PLv1 median differ by more than this fraction of PLv1. */
export const RELIABLE_GAP = 0.2;

/** Lighthouse raises the quiet window to this when DevTools throttling is on. Longer than PLv1's 2 s quiet. */
export const LIGHTHOUSE_QUIET_FLOOR_MS = nonSimulatedSettingsOverrides.networkQuietThresholdMs;

const round = (value) => (value == null ? null : Math.round(value));

/** Kilobits per second such that Lighthouse's DevTools conversion lands on `bitsPerSecond / 8` bytes per second. */
export function devtoolsKbps(bitsPerSecond) {
  return bitsPerSecond / 1024;
}

export function lighthouseThrottling() {
  return {
    rttMs: NETWORK.latencyMs,
    throughputKbps: devtoolsKbps(NETWORK.downloadBitsPerSecond),
    cpuSlowdownMultiplier: NETWORK.cpuThrottling,
    requestLatencyMs: NETWORK.latencyMs,
    downloadThroughputKbps: devtoolsKbps(NETWORK.downloadBitsPerSecond),
    uploadThroughputKbps: devtoolsKbps(NETWORK.uploadBitsPerSecond),
  };
}

/** Settings for one navigation. The quiet window is then raised by Lighthouse to {@link LIGHTHOUSE_QUIET_FLOOR_MS}. */
export function lighthouseSettings(userAgent) {
  const profile = PROFILES[RANK_PROFILE];
  return {
    formFactor: RANK_PROFILE,
    screenEmulation: {
      mobile: profile.mobile,
      width: profile.width,
      height: profile.height,
      deviceScaleFactor: profile.deviceScaleFactor,
      disabled: false,
    },
    throttlingMethod: "devtools",
    throttling: lighthouseThrottling(),
    emulatedUserAgent: userAgent,
    onlyAudits: [...AVOIDABLE_AUDITS, "total-byte-weight"],
    maxWaitForLoad: END_OF_LOAD.hardCapMs,
    maxWaitForFcp: END_OF_LOAD.hardCapMs,
    disableFullPageScreenshot: true,
    skipAboutBlank: true,
  };
}

function wastedOnItems(audit) {
  const items = audit?.details?.items ?? [];
  let sum = 0;
  for (const item of items) {
    const bytes = item?.wastedBytes;
    if (typeof bytes === "number" && Number.isFinite(bytes) && bytes > 0) sum += bytes;
  }
  return sum;
}

/** Sum of item `wastedBytes` for the documented audits. Sub-items are not added again. */
export function wastedFromAudits(audits) {
  const byAudit = {};
  let sum = 0;
  for (const id of AVOIDABLE_AUDITS) {
    const bytes = wastedOnItems(audits?.[id]);
    byAudit[id] = round(bytes);
    sum += bytes;
  }
  return { wastedBytes: round(sum), byAudit };
}

export function pageFromLighthouse(lhr) {
  const { wastedBytes, byAudit } = wastedFromAudits(lhr?.audits);
  const total = lhr?.audits?.["total-byte-weight"]?.numericValue;
  const totalBytes = typeof total === "number" && Number.isFinite(total) ? round(total) : null;
  const runtimeError = lhr?.runtimeError?.message || null;
  const tooSmall = totalBytes != null && totalBytes < MIN_PAGE_BYTES;
  const ok = !runtimeError && totalBytes != null && !tooSmall;
  return {
    ok,
    wastedBytes: ok ? wastedBytes : null,
    totalBytes,
    byAudit,
    error: runtimeError || (tooSmall ? "Page was under the minimum size; treated as a block page." : null),
  };
}

export function totalsAgree(lhTotal, plv1Total, gap = RELIABLE_GAP) {
  if (lhTotal == null || plv1Total == null || !(plv1Total > 0)) return false;
  return Math.abs(lhTotal - plv1Total) / plv1Total <= gap;
}

/**
 * Median avoidable bytes and median Lighthouse total across ok pages.
 * The share uses the published PLv1 median as the denominator, and is null when the two totals disagree.
 */
/** Overlapping audits can sum past the bytes that were transferred. A page cannot avoid more than it sent. */
function cappedWaste(page) {
  return Math.min(page.wastedBytes, page.totalBytes);
}

export function aggregateAvoidable(pages, plv1Total) {
  const ok = (pages ?? []).filter((page) => page.ok && page.wastedBytes != null && page.totalBytes != null);
  const bytes = round(median(ok.map(cappedWaste)));
  const lhBytes = round(median(ok.map((page) => page.totalBytes)));
  const reliable = totalsAgree(lhBytes, plv1Total);
  const share = reliable && bytes != null ? bytes / plv1Total : null;
  return { bytes, lhBytes, reliable, share, pageCount: ok.length };
}

export function yearlyImpact(bytes, rank, hosting) {
  if (bytes == null || !rank) return null;
  const annual = annualFromMedian(bytes, rank, hosting === "quebec" ? "quebec" : hosting);
  return { kwh: annual.operationalKwhYear, tonnes: annual.tonnesYear };
}

export function emptyAvoidable() {
  return {
    bytes: null,
    lhBytes: null,
    share: null,
    reliable: false,
    yearlyKwh: null,
    yearlyTonnes: null,
    pages: [],
  };
}

/** Plain avoidable object for one organization, ready for labelAvoidable. */
export function summarizeAvoidable(rawSite, plv1Total, rank, hosting, measuredOn = null) {
  const okPages = (rawSite?.pages ?? []).filter(
    (page) => page.ok && page.wastedBytes != null && page.totalBytes != null,
  );
  const summary = aggregateAvoidable(okPages, plv1Total);
  const impact = yearlyImpact(summary.bytes, rank, hosting);
  return {
    bytes: summary.bytes,
    lhBytes: summary.lhBytes,
    share: summary.share,
    reliable: summary.reliable,
    yearlyKwh: impact?.kwh ?? null,
    yearlyTonnes: impact?.tonnes ?? null,
    pages: okPages.map((page) => ({
      url: page.url,
      wastedBytes: round(cappedWaste(page)),
      totalBytes: round(page.totalBytes),
    })),
    measuredOn: measuredOn ? String(measuredOn).slice(0, 10) : null,
  };
}

/** Two significant figures. Display rounding for the yearly estimate. */
export function sigfigs(value, figures = 2) {
  if (value == null || !Number.isFinite(value)) return null;
  if (value === 0) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const digits = Math.floor(Math.log10(abs));
  const factor = 10 ** (figures - 1 - digits);
  return (sign * Math.round(abs * factor)) / factor;
}
