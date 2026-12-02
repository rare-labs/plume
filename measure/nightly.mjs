// One nightly pass: crawl the cohort, rebuild results.json, append the rows to Supabase.
// A scheduled or hand-started run stops before the crawl when the Supabase secrets are missing.
//
//   node measure/nightly.mjs                 crawl, rebuild, append
//   node measure/nightly.mjs --dry-run       check the history gate, then exercise the row builder
//   node measure/nightly.mjs --no-history    local only: crawl and rebuild, do not append
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { appendCrawl, historyGate, rowsFromCrawl } from "./record-run.mjs";

function step(args) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`nightly: ${args.join(" ")} exited ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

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

function dryRun(gate) {
  const record = rowsFromCrawl(fixture(), { gitSha: "dry-run", status: "ok" });
  console.log(
    `dry-run: ${record.pages.length} page rows, protocol ${record.run.protocol}, status ${record.run.status}`,
  );
  if (gate.message) console.warn(gate.message);
  else console.log("dry-run: secrets are set; this mode does not write to Supabase or results.json");
}

export async function runNightly(argv = process.argv.slice(2), env = process.env) {
  const dry = argv.includes("--dry-run");
  const noHistory = argv.includes("--no-history");
  const gate = historyGate({ env, eventName: env.GITHUB_EVENT_NAME ?? "", noHistory });
  if (!gate.ok) {
    console.error(gate.message);
    return 1;
  }
  if (dry) {
    dryRun(gate);
    return 0;
  }
  step(["measure/crawl.mjs", "--ua=plumebot"]);
  step(["measure/compute.mjs"]);
  if (gate.skip) {
    console.warn(gate.message);
    return 0;
  }
  const crawl = JSON.parse(readFileSync("data/raw/crawl-plv1.json", "utf8"));
  const result = await appendCrawl(crawl, {
    region: env.PLUME_REGION || "github-actions",
    gitSha: env.GITHUB_SHA || null,
  });
  if (!result.recorded) {
    console.error(result.warning ?? "The crawl was not appended to Supabase.");
    return 1;
  }
  console.log(`appended run ${result.runId} (${result.pageCount} page rows)`);
  return 0;
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
  process.exitCode = await runNightly();
}
