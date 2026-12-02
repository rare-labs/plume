import { aggregateAvoidable } from "./avoidable.mjs";

/**
 * A crawl-only rebuild has no new Lighthouse file. Keep the avoidable pages already published
 * for each organization so the nightly results.json does not wipe them, and retarget the share
 * at the new PLv1 median. The share is withheld when that median and the kept Lighthouse total
 * disagree by more than the usual gap.
 */

function plain(value) {
  if (value != null && typeof value === "object" && "value" in value) return value.value;
  return value ?? null;
}

export function retargetAvoidable(block, plv1Total) {
  if (!block || !Array.isArray(block.pages) || block.pages.length === 0) return block;
  const summary = aggregateAvoidable(
    block.pages.map((page) => ({
      ok: true,
      url: page.url,
      wastedBytes: plain(page.wastedBytes),
      totalBytes: plain(page.totalBytes),
    })),
    plain(plv1Total),
  );
  const next = structuredClone(block);
  next.reliable = summary.reliable;
  if (next.share != null && typeof next.share === "object" && "value" in next.share) next.share.value = summary.share;
  else next.share = summary.share;
  return next;
}

export function carryAvoidable(next, previous, lighthouseMeasured) {
  if (lighthouseMeasured) return next;
  const prior = new Map((previous?.sites ?? []).map((site) => [site.slug, site.avoidable]));
  for (const site of next.sites ?? []) {
    const kept = prior.get(site.slug);
    if (kept) site.avoidable = retargetAvoidable(kept, site.bytesMedian);
  }
  return next;
}
