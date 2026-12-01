import assert from "node:assert/strict";
import test from "node:test";
import { compareMigrations, normalizeSql, readManifest, readRepoMigrations, sqlHash } from "../scripts/migrations.mjs";

const repo = readRepoMigrations();
const applied = readManifest();

test("supabase/migrations matches the applied history", () => {
  const { problems, pending } = compareMigrations(repo, applied);
  assert.deepEqual(problems, []);
  for (const entry of pending) assert.ok(entry.version > applied.at(-1).version);
});

test("a migration file under a version that was never applied is drift", () => {
  const stray = { version: "20261130190000", name: "measurement_history", sha256: applied[0].sha256 };
  const { problems } = compareMigrations([stray, ...repo], applied);
  assert.match(problems.join("\n"), /20261130190000_measurement_history\.sql is older than the latest applied/);
});

test("a missing, renamed or edited applied migration is drift", () => {
  const [first, ...rest] = repo;
  assert.match(compareMigrations(rest, applied).problems.join("\n"), /applied but missing/);
  assert.match(compareMigrations([{ ...first, name: "renamed" }, ...rest], applied).problems.join("\n"), /named/);
  assert.match(compareMigrations([{ ...first, sha256: "0" }, ...rest], applied).problems.join("\n"), /differs/);
});

test("normalization ignores comments, whitespace and the withheld admin email only", () => {
  const applied = "insert into plume_private.admins (email) values ('someone@example.org')\non conflict do nothing;";
  const public_ =
    "-- withheld\ninsert into plume_private.admins (email)   values ('<admin-email>')\non conflict do nothing";
  assert.equal(sqlHash(applied), sqlHash(public_));
  assert.notEqual(sqlHash("grant select on t to anon"), sqlHash("grant select on t to authenticated"));
  assert.equal(normalizeSql("a  \n  b;"), "a b");
});

test("no migration in the public repo contains an email address", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(dir))
    assert.doesNotMatch(readFileSync(new URL(file, dir), "utf8"), /[\w.+-]+@[\w-]+\.\w/);
});

test("the applied migration drops admin_pages and indexes page_measurements.run_id", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(
    new URL("../supabase/migrations/20261201031500_drop_admin_pages_index_run_id.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /drop function if exists public\.admin_pages\(text\)/);
  assert.match(sql, /on plume_private\.page_measurements \(run_id\)/);
  assert.equal(
    compareMigrations(repo, applied).pending.some((entry) => entry.version === "20261201031500"),
    false,
  );
});
