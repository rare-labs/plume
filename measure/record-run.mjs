// Appends one finished crawl to plume_private.runs and plume_private.page_measurements.
// Insert only. The tables reject UPDATE and DELETE.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CO2JS_VERSION } from "./model.mjs";
import { isSplit } from "./protocol.mjs";

export const SECRET_URL = "SUPABASE_URL";
export const SECRET_KEY = "SUPABASE_SERVICE_ROLE_KEY";

export function missingSecretNames(env = process.env) {
  return [SECRET_URL, SECRET_KEY].filter((name) => !String(env[name] ?? "").trim());
}

export function missingSecretsWarning(env = process.env) {
  const missing = missingSecretNames(env);
  if (!missing.length) return null;
  const verb = missing.length === 1 ? "is" : "are";
  return `Warning: ${missing.join(" and ")} ${verb} not set. The crawl was not appended to Supabase. History stays empty until those repository secrets exist. The crawl result is still in the job artifact.`;
}

/**
 * A scheduled or hand-started nightly run must append. Local runs skip history only with --no-history.
 * @returns {{ ok: boolean, skip: boolean, message: string | null }}
 */
export function historyGate({ env = process.env, eventName = "", noHistory = false } = {}) {
  const scheduled = eventName === "schedule" || eventName === "workflow_dispatch";
  if (scheduled && noHistory) {
    return {
      ok: false,
      skip: false,
      message:
        "--no-history is not allowed when the nightly workflow is scheduled or started by hand. The run has to append to Supabase.",
    };
  }
  const warning = missingSecretsWarning(env);
  if (!warning) return { ok: true, skip: false, message: null };
  if (!scheduled && noHistory) return { ok: true, skip: true, message: warning };
  const missing = missingSecretNames(env);
  const verb = missing.length === 1 ? "is" : "are";
  const pronoun = missing.length === 1 ? "it" : "them";
  return {
    ok: false,
    skip: false,
    message:
      `${missing.join(" and ")} ${verb} not set. A nightly run must append the crawl to Supabase and will not continue without ${pronoun}. ` +
      "Set the missing repository secret. A local run that should skip history has to pass --no-history.",
  };
}

/** One insertable run row and one page row per pass. Skipped URLs are excluded rows. */
export function rowsFromCrawl(crawl, meta = {}) {
  const startedAt = crawl.startedAt ?? new Date().toISOString();
  const finishedAt = crawl.savedAt ?? crawl.finishedAt ?? new Date().toISOString();
  const run = {
    measured_at: startedAt,
    started_at: startedAt,
    finished_at: finishedAt,
    protocol: crawl.protocol,
    co2js_version: meta.co2jsVersion ?? CO2JS_VERSION,
    git_sha: meta.gitSha ?? null,
    status: meta.status ?? "ok",
    note: meta.note ?? null,
  };
  const pages = [];
  for (const site of crawl.sites ?? []) {
    for (const page of site.pages ?? []) {
      for (const [profile, measured] of Object.entries(page.profiles ?? {})) {
        const totals = (measured.passes ?? []).filter((pass) => pass.ok).map((pass) => pass.total);
        const split = Boolean(measured.split) || isSplit(totals);
        (measured.passes ?? []).forEach((pass, index) => {
          const ok = Boolean(pass.ok);
          pages.push({
            site_slug: site.slug,
            url: page.url ?? pass.url,
            role: page.role ?? "page",
            profile,
            pass_index: index,
            bytes: Number.isFinite(pass.total) ? Math.round(pass.total) : null,
            requests: Number.isFinite(pass.requests) ? Math.round(pass.requests) : null,
            timings: {
              durationMs: pass.durationMs ?? null,
              cutoff: pass.cutoff ?? null,
              phases: pass.phases ?? null,
            },
            value_status: "measured",
            value_source: "PLv1 pass",
            excluded: !ok || split,
            excluded_reason: !ok ? pass.error || "not ok" : split ? "split" : null,
            ok,
          });
        });
      }
    }
    for (const url of site.skipped ?? []) {
      pages.push({
        site_slug: site.slug,
        url,
        role: "skipped",
        profile: null,
        pass_index: null,
        bytes: null,
        requests: null,
        timings: null,
        value_status: null,
        value_source: null,
        excluded: true,
        excluded_reason: "robots.txt",
        ok: false,
      });
    }
  }
  return { run, pages };
}

/**
 * Inserts the run, then its pages. The client is a Supabase client. This function never
 * calls update, delete, or upsert.
 */
export async function insertRun(client, record) {
  const db = client.schema("plume_private");
  const inserted = await db.from("runs").insert(record.run).select("id").single();
  if (inserted.error) throw new Error(inserted.error.message);
  const runId = inserted.data.id;
  if (record.pages.length) {
    const pages = record.pages.map((page) => ({ ...page, run_id: runId }));
    const written = await db.from("page_measurements").insert(pages);
    if (written.error) throw new Error(written.error.message);
  }
  return runId;
}

export async function appendCrawl(crawl, meta, env = process.env) {
  const warning = missingSecretsWarning(env);
  if (warning) return { recorded: false, warning };
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(env[SECRET_URL], env[SECRET_KEY], {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const runId = await insertRun(client, rowsFromCrawl(crawl, meta));
  return { recorded: true, warning: null, runId };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCli) {
  const crawlPath = process.argv[2] ?? new URL("../data/raw/crawl-plv1.json", import.meta.url);
  const crawl = JSON.parse(readFileSync(crawlPath, "utf8"));
  const result = await appendCrawl(crawl, { gitSha: process.env.GITHUB_SHA ?? null });
  if (result.warning) {
    console.warn(result.warning);
    process.exit(0);
  }
  console.log(`appended run ${result.runId}`);
}
