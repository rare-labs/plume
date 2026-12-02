import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { carryAvoidable } from "../measure/carry-avoidable.mjs";
import { insertRun, missingSecretsWarning, rowsFromCrawl, SECRET_KEY, SECRET_URL } from "../measure/record-run.mjs";

const sql = readFileSync(
  new URL("../supabase/migrations/20261201080000_append_only_runs.sql", import.meta.url),
  "utf8",
);

function spyClient() {
  const ops = [];
  const from = (table) => {
    const api = {
      insert(payload) {
        ops.push({ op: "insert", table, payload });
        return api;
      },
      select() {
        return api;
      },
      update(payload) {
        ops.push({ op: "update", table, payload });
        return api;
      },
      delete() {
        ops.push({ op: "delete", table });
        return api;
      },
      upsert(payload) {
        ops.push({ op: "upsert", table, payload });
        return api;
      },
      single: async () => ({ data: { id: "11111111-1111-4111-8111-111111111111" }, error: null }),
      then(resolve, reject) {
        return Promise.resolve({ data: null, error: null }).then(resolve, reject);
      },
    };
    return api;
  };
  return { ops, schema: () => ({ from }) };
}

const crawl = {
  protocol: "PLv1",
  startedAt: "2026-12-01T08:00:00.000Z",
  savedAt: "2026-12-01T09:00:00.000Z",
  sites: [
    {
      slug: "example",
      skipped: ["https://example.ca/no"],
      pages: [
        {
          url: "https://example.ca/",
          role: "homepage",
          profiles: {
            desktop: {
              passes: [
                {
                  ok: true,
                  total: 120000.4,
                  requests: 42.2,
                  durationMs: 1500,
                  cutoff: "quiet",
                  phases: { settle: "quiet" },
                },
                { ok: true, total: 80000, requests: 30, durationMs: 900, cutoff: "quiet" },
              ],
            },
          },
        },
      ],
    },
  ],
};

test("the nightly migration is append-only and closed to the public roles", () => {
  assert.match(sql, /create trigger runs_append_only/);
  assert.match(sql, /create trigger page_measurements_append_only/);
  assert.match(sql, /before update or delete on plume_private\.runs/);
  assert.match(sql, /before update or delete on plume_private\.page_measurements/);
  assert.match(sql, /raise exception '% is append-only'/);
  assert.match(sql, /revoke update, delete, truncate on table plume_private\.runs/);
  assert.match(sql, /revoke update, delete, truncate on table plume_private\.page_measurements/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /grant select, insert on table plume_private\.runs to service_role/);
  assert.doesNotMatch(sql, /grant\s+(update|delete|all)\b/i);
  assert.match(sql, /started_at/);
  assert.match(sql, /finished_at/);
  assert.match(sql, /git_sha/);
  assert.match(sql, /pass_index/);
  assert.match(sql, /value_status/);
  assert.match(sql, /excluded/);
  assert.match(sql, /page_measurements_org_time_idx/);
  assert.match(sql, /runs_started_at_idx/);
});

test("the writer only inserts", async () => {
  const client = spyClient();
  const record = rowsFromCrawl(crawl, { gitSha: "abc", status: "ok" });
  const runId = await insertRun(client, record);
  assert.equal(runId, "11111111-1111-4111-8111-111111111111");
  assert.deepEqual(
    client.ops.map((op) => op.op),
    ["insert", "insert"],
  );
  assert.deepEqual(
    client.ops.map((op) => op.table),
    ["runs", "page_measurements"],
  );
  assert.equal(client.ops[0].payload.status, "ok");
  assert.equal(client.ops[0].payload.protocol, "PLv1");
  assert.equal(client.ops[0].payload.git_sha, "abc");
  assert.equal(client.ops[0].payload.co2js_version, "0.19.0");
  const pages = client.ops[1].payload;
  assert.equal(pages.length, 3);
  assert.equal(pages[0].run_id, runId);
  assert.equal(pages[0].pass_index, 0);
  assert.equal(pages[0].bytes, 120000);
  assert.equal(pages[0].requests, 42);
  assert.equal(pages[0].value_status, "measured");
  assert.equal(pages[0].timings.durationMs, 1500);
  assert.equal(pages[0].excluded, false);
  assert.equal(pages[2].role, "skipped");
  assert.equal(pages[2].excluded, true);
  assert.equal(pages[2].excluded_reason, "robots.txt");
});

test("a crawl-only rebuild keeps the published avoidable block", () => {
  const previous = { sites: [{ slug: "example", avoidable: { bytes: { value: 10, status: "measured" } } }] };
  const next = { sites: [{ slug: "example", avoidable: { bytes: { value: null, status: "measured" } } }] };
  carryAvoidable(next, previous, false);
  assert.equal(next.sites[0].avoidable.bytes.value, 10);
  const replaced = { sites: [{ slug: "example", avoidable: { bytes: { value: 4, status: "measured" } } }] };
  carryAvoidable(replaced, previous, true);
  assert.equal(replaced.sites[0].avoidable.bytes.value, 4);
});

test("a carried avoidable block keeps its pages and retargets the share at the new median", () => {
  const previous = {
    sites: [
      {
        slug: "example",
        avoidable: {
          bytes: { value: 100, status: "measured", source: "kept" },
          share: { value: 0.5, status: "modelled", source: "kept" },
          reliable: true,
          pages: [{ url: "https://example.ca/", wastedBytes: { value: 100 }, totalBytes: { value: 1000 } }],
        },
      },
    ],
  };
  const next = { sites: [{ slug: "example", bytesMedian: { value: 1000 }, avoidable: { bytes: { value: null } } }] };
  carryAvoidable(next, previous, false);
  assert.equal(next.sites[0].avoidable.bytes.value, 100);
  assert.equal(next.sites[0].avoidable.pages[0].url, "https://example.ca/");
  assert.equal(next.sites[0].avoidable.reliable, true);
  assert.equal(next.sites[0].avoidable.share.value, 0.1);
  const far = { sites: [{ slug: "example", bytesMedian: { value: 2000 }, avoidable: {} }] };
  carryAvoidable(far, previous, false);
  assert.equal(far.sites[0].avoidable.reliable, false);
  assert.equal(far.sites[0].avoidable.share.value, null);
  assert.equal(far.sites[0].avoidable.bytes.value, 100);
});

test("missing secrets warn and do not fail", () => {
  const warning = missingSecretsWarning({});
  assert.match(warning, new RegExp(SECRET_URL));
  assert.match(warning, new RegExp(SECRET_KEY));
  assert.equal(
    missingSecretsWarning({ SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" }),
    null,
  );
});
