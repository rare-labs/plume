// Plume Page Load v1. Every number that defines a measurement lives here.
// METHODS.md documents these exports; change both together and bump PROTOCOL.

export const PROTOCOL = "PLv1";

export const PROFILES = {
  desktop: { width: 1350, height: 940, deviceScaleFactor: 1, mobile: false },
  mobile: { width: 412, height: 823, deviceScaleFactor: 1.75, mobile: true },
};

/** The profile that sets the public rank. */
export const RANK_PROFILE = "desktop";

export const NETWORK = {
  downloadBitsPerSecond: 10_000_000,
  uploadBitsPerSecond: 5_000_000,
  latencyMs: 40,
  cpuThrottling: 1,
};

export const END_OF_LOAD = {
  quietMs: 2_000,
  settleCapMs: 20_000,
  scrollIntervalMs: 300,
  scrollMaxViewports: 20,
  afterScrollCapMs: 10_000,
  hardCapMs: 30_000,
  pollMs: 100,
};

export const PASSES = {
  base: 3,
  extra: 2,
  spreadThreshold: 0.15,
  splitMinSide: 2,
};

/** A page under this many bytes is a block page or a splash, not the page. */
export const MIN_PAGE_BYTES = 8_000;

/**
 * How the interior pages are chosen. The seed is `<slug>:<YYYY-MM>` in UTC, so every nightly run in
 * one month picks the same pages. The hash is SHA-256 of the seed, a newline, and the URL.
 */
export const SAMPLE = {
  maxSitemaps: 25,
  maxCandidates: 4000,
  maxDepth: 3,
};

export const UA_MODES = ["chrome", "plumebot"];
export const DEFAULT_UA = "plumebot";
export const PLUMEBOT_INFO_URL = "https://github.com/rare-labs/plume/blob/main/METHODS.md#plumebot";
export const PLUMEBOT_TOKEN = `PlumeBot/1.0 (+${PLUMEBOT_INFO_URL})`;

export const CHROME_FLAGS = [
  "--no-sandbox",
  "--disable-dev-shm-usage",
  // Keep cross-site iframes in the page's process so their requests reach the page's Network domain.
  "--disable-features=site-per-process,IsolateOrigins",
  "--disable-site-isolation-trials",
];

export function region() {
  return process.env.PLUME_REGION || "unknown";
}

export function median(values) {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** (max − min) / median, or null when the median is zero or missing. */
export function spread(values) {
  const finite = values.filter((value) => Number.isFinite(value));
  const mid = median(finite);
  if (!mid) return null;
  return (Math.max(...finite) - Math.min(...finite)) / mid;
}

export function needsExtraPasses(totals) {
  const value = spread(totals);
  return value != null && value > PASSES.spreadThreshold;
}

/**
 * True when a page served two different versions across passes: after all extra passes, the sorted
 * totals have a gap wider than the spread threshold with at least `splitMinSide` passes on each side.
 * A single outlier pass is not a split; the median already ignores it.
 */
export function isSplit(totals) {
  const sorted = totals.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length < PASSES.base + PASSES.extra) return false;
  for (let index = PASSES.splitMinSide; index <= sorted.length - PASSES.splitMinSide; index++) {
    const lower = sorted[index - 1];
    if (lower > 0 && (sorted[index] - lower) / lower > PASSES.spreadThreshold) return true;
  }
  return false;
}

/**
 * settle: how the wait after `load` ended ("quiet" | "cap").
 * afterScroll: how the wait after scrolling ended ("quiet" | "cap10" | "cap30").
 * The 20 s cap wins because it says the page never went quiet after load.
 */
export function decideCutoff({ settle, afterScroll }) {
  if (settle === "cap") return "cap20";
  if (afterScroll === "quiet") return "quiet";
  return "cap30";
}

export function chromeMajor(version) {
  const match = /(\d+)\./.exec(version || "");
  return match ? match[1] : "131";
}

export function userAgentFor(profile, ua, chromeVersion) {
  const major = chromeMajor(chromeVersion);
  const base = PROFILES[profile].mobile
    ? `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Mobile Safari/537.36`
    : `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
  return ua === "plumebot" ? `${base} ${PLUMEBOT_TOKEN}` : base;
}

export function userAgentMetadataFor(profile, chromeVersion) {
  const major = chromeMajor(chromeVersion);
  const mobile = PROFILES[profile].mobile;
  return {
    brands: [
      { brand: "Chromium", version: major },
      { brand: "Google Chrome", version: major },
      { brand: "Not.A/Brand", version: "99" },
    ],
    fullVersion: `${major}.0.0.0`,
    platform: mobile ? "Android" : "Windows",
    platformVersion: mobile ? "10.0.0" : "10.0.0",
    architecture: mobile ? "" : "x86",
    model: mobile ? "K" : "",
    mobile,
  };
}

export function isMediaRequest({ type, mimeType }) {
  return type === "Media" || /^(video|audio)\//i.test(mimeType || "");
}

export const SNAPSHOT = {
  PROTOCOL,
  PROFILES,
  RANK_PROFILE,
  NETWORK,
  END_OF_LOAD,
  PASSES,
  MIN_PAGE_BYTES,
  SAMPLE,
  DEFAULT_UA,
  PLUMEBOT_INFO_URL,
  PLUMEBOT_TOKEN,
  CHROME_FLAGS,
};
