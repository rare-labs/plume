// Nightly Plume Page Load v1 crawl.
//   node measure/nightly.mjs            crawl, regenerate results.json, append the run
//   node measure/nightly.mjs --dry-run  no Chrome, no network, no writes; warns if secrets are absent
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { appendCrawl, missingSecretsWarning, rowsFromCrawl } from "./record-run.mjs";

const dryRun = process.argv.includes("--dry-run");

function fixture() {
  const now = new Date().toISOString();
  return {
    protocol: "PLv1",
    startedAt: now,
    savedAt: now,
    sites: [
      {
        slug: "example",
        skipped: ["https://example.ca/blocked"],
        pages: [
          {
            url: "https://example.ca/",
            role: "homepage",
            profiles: {
              desktop: {
                split: false,
                passes: [
                  {
                    ok: true,
                    total: 100000,
                    requests: 40,
                    durationMs: 1200,
                    cutoff: "quiet",
                    phases: { settle: "quiet" },
                  },
                  { ok: false, total: 1000, requests: 1, durationMs: 300, cutoff: "error", error: "block page" },
                ],
              },
            },
          },
        ],
      },
    ],
  };
}

if (dryRun) {
  const record = rowsFromCrawl(fixture(), { gitSha: "dry-run", status: "ok" });
  const warning = missingSecretsWarning();
  console.log(
    `dry-run: ${record.pages.length} page rows, protocol ${record.run.protocol}, status ${record.run.status}`,
  );
  if (warning) console.warn(warning);
  else console.log("dry-run: secrets are set; this mode does not write to Supabase or results.json");
  process.exit(0);
}

function step(args) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

step(["measure/crawl.mjs", "--ua=plumebot"]);
step(["measure/compute.mjs"]);
console.log("results.json regenerated from this crawl");

const crawl = JSON.parse(readFileSync(new URL("../data/raw/crawl-plv1.json", import.meta.url), "utf8"));
const result = await appendCrawl(crawl, { gitSha: process.env.GITHUB_SHA ?? null });
if (result.warning) {
  console.warn(result.warning);
  process.exit(0);
}
console.log(`appended run ${result.runId}`);
