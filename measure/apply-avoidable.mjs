import { readFileSync, writeFileSync } from "node:fs";
import { summarizeAvoidable } from "./avoidable.mjs";
import { labelAvoidable, RESULTS_SCHEMA_VERSION } from "./labels.mjs";

const resultsPath = new URL("../data/public/results.json", import.meta.url);
const rawPath = new URL("../data/raw/lighthouse-plv1.json", import.meta.url);
const results = JSON.parse(readFileSync(resultsPath, "utf8"));
const run = JSON.parse(readFileSync(rawPath, "utf8"));
const bySlug = new Map((run.sites ?? []).map((site) => [site.slug, site]));

results.schemaVersion = RESULTS_SCHEMA_VERSION;
for (const site of results.sites) {
  const plain = summarizeAvoidable(
    bySlug.get(site.slug),
    site.bytesMedian.value,
    site.cruxRank.value,
    site.hosting.value,
    run.savedAt,
  );
  site.avoidable = labelAvoidable(plain);
}

writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`);
const reliable = results.sites.filter((site) => site.avoidable.reliable).map((site) => site.slug);
const withheld = results.sites
  .filter((site) => site.avoidable.bytes.value != null && !site.avoidable.reliable)
  .map((site) => site.slug);
console.log(`reliable: ${reliable.join(", ") || "(none)"}`);
console.log(`not yet reliable: ${withheld.join(", ") || "(none)"}`);
