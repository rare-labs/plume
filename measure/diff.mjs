// Pure comparison of two published results files. No git, no network.
import { sampleSeed } from "./basket.mjs";

export const WH_FLAG = 0.25;
export const DIFF_MARKER = "plume-data-diff";

function plain(value) {
  if (value != null && typeof value === "object" && "value" in value) return value.value;
  return value ?? null;
}

function finite(value) {
  const number = plain(value);
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function gradeOf(site) {
  const grade = plain(site?.grade);
  return typeof grade === "string" && grade ? grade : null;
}

function recordedBasket(site) {
  if (!site?.basket || typeof site.basket !== "object") return null;
  const urls = Array.isArray(site.basket.urls) ? site.basket.urls.filter((url) => typeof url === "string") : [];
  const seed = typeof site.basket.seed === "string" && site.basket.seed ? site.basket.seed : null;
  return { seed, urls };
}

function derivedSeed(slug, measuredLabel) {
  if (typeof measuredLabel !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(measuredLabel)) return null;
  return sampleSeed(slug, new Date(`${measuredLabel}T00:00:00Z`));
}

/** Page lists and seeds from a raw PLv1 crawl, keyed by slug. */
export function basketFromCrawl(crawl) {
  const out = {};
  for (const site of crawl?.sites ?? []) {
    if (!site?.slug) continue;
    out[site.slug] = {
      seed: typeof site.sample?.seed === "string" ? site.sample.seed : null,
      urls: (site.pages ?? []).map((page) => page.url).filter((url) => typeof url === "string"),
    };
  }
  return out;
}

function whFlagged(before, after) {
  if (before == null && after == null) return false;
  if (before == null || after == null) return true;
  if (before === after) return false;
  if (before === 0) return after !== 0;
  return Math.abs(after - before) / Math.abs(before) > WH_FLAG;
}

function pageChange(beforeUrls, afterUrls) {
  if (beforeUrls == null) return { recorded: false, added: [], removed: [] };
  const before = new Set(beforeUrls);
  const after = new Set(afterUrls ?? []);
  return {
    recorded: true,
    added: [...after].filter((url) => !before.has(url)),
    removed: [...before].filter((url) => !after.has(url)),
  };
}

function orgRow(slug, before, after, beforeBasket, afterBasket, beforeLabel) {
  if (!before) {
    return {
      slug,
      name: after.name,
      status: "new",
      flagged: true,
      reasons: ["new"],
      whBefore: null,
      whAfter: finite(after.wh),
      gradeBefore: null,
      gradeAfter: gradeOf(after),
      seedBefore: null,
      seedAfter: afterBasket?.seed ?? null,
      pages: pageChange(null, afterBasket?.urls ?? []),
    };
  }
  if (!after) {
    return {
      slug,
      name: before.name,
      status: "removed",
      flagged: true,
      reasons: ["removed"],
      whBefore: finite(before.wh),
      whAfter: null,
      gradeBefore: gradeOf(before),
      gradeAfter: null,
      seedBefore: beforeBasket?.seed ?? derivedSeed(slug, beforeLabel),
      seedAfter: null,
      pages: pageChange(beforeBasket?.urls ?? null, []),
    };
  }
  const whBefore = finite(before.wh);
  const whAfter = finite(after.wh);
  const gradeBefore = gradeOf(before);
  const gradeAfter = gradeOf(after);
  const reasons = [];
  if (whFlagged(whBefore, whAfter)) reasons.push("wh");
  if (gradeBefore !== gradeAfter) reasons.push("grade");
  const seedBefore = beforeBasket?.seed ?? derivedSeed(slug, beforeLabel);
  return {
    slug,
    name: after.name ?? before.name,
    status: "changed",
    flagged: reasons.length > 0,
    reasons,
    whBefore,
    whAfter,
    gradeBefore,
    gradeAfter,
    seedBefore,
    seedAfter: afterBasket?.seed ?? null,
    seedBeforeDerived: !beforeBasket?.seed && seedBefore != null,
    pages: pageChange(beforeBasket?.urls ?? null, afterBasket?.urls ?? []),
  };
}

/**
 * @param {object} before published results
 * @param {object} after published results
 * @param {{ afterBaskets?: Record<string, {seed: string|null, urls: string[]}> }} [options]
 */
export function diffResults(before, after, options = {}) {
  const beforeSites = new Map((before?.sites ?? []).map((site) => [site.slug, site]));
  const afterSites = new Map((after?.sites ?? []).map((site) => [site.slug, site]));
  const slugs = [...new Set([...beforeSites.keys(), ...afterSites.keys()])];
  const orgs = slugs.map((slug) => {
    const previous = beforeSites.get(slug);
    const next = afterSites.get(slug);
    const fromCrawl = options.afterBaskets?.[slug];
    return orgRow(
      slug,
      previous,
      next,
      recordedBasket(previous),
      fromCrawl ?? recordedBasket(next),
      before?.measuredLabel,
    );
  });
  return {
    measuredBefore: before?.measuredLabel ?? null,
    measuredAfter: after?.measuredLabel ?? null,
    orgs,
    flagged: orgs.filter((org) => org.flagged).map((org) => ({ slug: org.slug, reasons: org.reasons })),
  };
}

export function labelFor(diff) {
  return diff.flagged.length ? "data-flagged" : "data-clean";
}

function showNumber(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-CA", { maximumSignificantDigits: 4 }).format(value);
}

function showMove(before, after) {
  if (before == null || after == null || before === 0) return "";
  const pct = Math.round(((after - before) / Math.abs(before)) * 100);
  if (pct === 0) return "";
  return ` (${pct > 0 ? "+" : ""}${pct}%)`;
}

function cell(value) {
  return String(value ?? "—").replaceAll("|", "\\|");
}

function pageCell(org) {
  if (!org.pages.recorded) return "previous pages were not saved";
  if (!org.pages.added.length && !org.pages.removed.length) return "unchanged";
  const parts = [];
  if (org.pages.added.length) parts.push(`added ${org.pages.added.join(", ")}`);
  if (org.pages.removed.length) parts.push(`removed ${org.pages.removed.join(", ")}`);
  return parts.join("; ");
}

function seedCell(org) {
  const before =
    org.seedBefore == null
      ? "—"
      : org.seedBeforeDerived
        ? `${org.seedBefore} (from the previous date)`
        : org.seedBefore;
  return `${before} → ${org.seedAfter ?? "—"}`;
}

/**
 * Markdown body for the data pull request. The first line is the machine-readable marker.
 * @param {ReturnType<typeof diffResults>} diff
 * @param {{ date: string, hasToken: boolean }} options
 */
export function renderDataPr(diff, { date, hasToken }) {
  const label = labelFor(diff);
  const marker = {
    date,
    label,
    flagged: diff.flagged,
  };
  const lines = [
    `<!-- ${DIFF_MARKER} ${JSON.stringify(marker)} -->`,
    "",
    `Nightly results for ${date}. Published file: \`data/public/results.json\`.`,
    "",
    `Measured ${diff.measuredBefore ?? "—"} → ${diff.measuredAfter ?? "—"}.`,
    "",
    "| | Organization | Wh/visit | Grade | Basket seed | Pages |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const org of diff.orgs) {
    const flag = org.flagged ? "⚠" : "";
    const wh = `${showNumber(org.whBefore)} → ${showNumber(org.whAfter)}${showMove(org.whBefore, org.whAfter)}`;
    const grade = `${org.gradeBefore ?? "—"} → ${org.gradeAfter ?? "—"}`;
    lines.push(`| ${flag} | ${cell(org.name)} | ${wh} | ${grade} | ${cell(seedCell(org))} | ${cell(pageCell(org))} |`);
  }
  lines.push("");
  if (diff.flagged.length) {
    lines.push(
      `${diff.flagged.length} organization${diff.flagged.length === 1 ? "" : "s"} moved more than 25% in Wh/visit or changed grade. Those rows are marked ⚠.`,
    );
  } else {
    lines.push("No organization moved more than 25% in Wh/visit or changed grade.");
  }
  lines.push("");
  if (hasToken) {
    lines.push("Opened with `DATA_PR_TOKEN`, so the pull request checks run on their own.");
  } else {
    lines.push(
      "`DATA_PR_TOKEN` is not set, so this pull request was opened with the default token and its checks do not start on their own. Schema and unit tests ran in the nightly job before this pull request was opened. Start the remaining checks by hand.",
    );
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

/** Which open data pull requests to update or close. Other pull requests are left alone. */
export function prActions(openPrs, branch) {
  const data = (openPrs ?? []).filter((pr) => String(pr.headRefName ?? "").startsWith("data/nightly-"));
  return {
    update: data.find((pr) => pr.headRefName === branch) ?? null,
    close: data.filter((pr) => pr.headRefName !== branch),
  };
}
