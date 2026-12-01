/**
 * A crawl-only rebuild has no new Lighthouse file. Keep the avoidable block already published
 * for each organization so the nightly results.json does not wipe it.
 */
export function carryAvoidable(next, previous, lighthouseMeasured) {
  if (lighthouseMeasured) return next;
  const prior = new Map((previous?.sites ?? []).map((site) => [site.slug, site.avoidable]));
  for (const site of next.sites ?? []) {
    const kept = prior.get(site.slug);
    if (kept) site.avoidable = kept;
  }
  return next;
}
