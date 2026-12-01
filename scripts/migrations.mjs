import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const MIGRATIONS_DIR = new URL("../supabase/migrations/", import.meta.url);
const MANIFEST = new URL("../supabase/applied-migrations.json", import.meta.url);
const FILE_NAME = /^(\d{14})_([a-z0-9_]+)\.sql$/;

/**
 * Comparable form of a migration: no comments, no runs of whitespace, no trailing semicolon, and every quoted
 * email address replaced by '<admin-email>' so the public repo never has to carry the address it seeds.
 */
export function normalizeSql(sql) {
  return sql
    .replace(/--[^\n]*/g, "")
    .replace(/'[^'\s]*@[^'\s]*'/g, "'<admin-email>'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/;$/, "");
}

export const sqlHash = (sql) => createHash("sha256").update(normalizeSql(sql)).digest("hex");

export function readRepoMigrations(dir = MIGRATIONS_DIR) {
  return readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => {
      const match = FILE_NAME.exec(file);
      if (!match) throw new Error(`supabase/migrations/${file} is not named <14-digit version>_<snake_name>.sql`);
      return { version: match[1], name: match[2], sha256: sqlHash(readFileSync(new URL(file, dir), "utf8")) };
    });
}

/** Rows from supabase_migrations.schema_migrations ({ version, name, statements }) to manifest entries. */
export function fromAppliedRows(rows) {
  return rows
    .map((row) => ({ version: String(row.version), name: row.name, sha256: sqlHash(row.statements.join("\n")) }))
    .sort((a, b) => a.version.localeCompare(b.version));
}

/**
 * Every applied migration must be in the repo with the same version, name and SQL. A repo migration that is not
 * applied is allowed only when it is newer than the newest applied one (waiting to be applied); anything older
 * was skipped or renamed, which is drift.
 */
export function compareMigrations(repo, applied) {
  const problems = [];
  const repoByVersion = new Map(repo.map((entry) => [entry.version, entry]));
  const appliedVersions = new Set(applied.map((entry) => entry.version));
  const latestApplied =
    applied
      .map((entry) => entry.version)
      .sort()
      .at(-1) ?? "";
  for (const entry of applied) {
    const local = repoByVersion.get(entry.version);
    if (!local) problems.push(`${entry.version}_${entry.name} is applied but missing from supabase/migrations`);
    else if (local.name !== entry.name)
      problems.push(`${entry.version} is applied as "${entry.name}" but named "${local.name}" in the repo`);
    else if (local.sha256 !== entry.sha256)
      problems.push(`${entry.version}_${entry.name}.sql differs from the SQL that was applied`);
  }
  const pending = [];
  for (const entry of repo.filter((candidate) => !appliedVersions.has(candidate.version))) {
    if (entry.version > latestApplied) pending.push(entry);
    else
      problems.push(
        `${entry.version}_${entry.name}.sql is older than the latest applied migration but was never applied`,
      );
  }
  return { problems, pending };
}

export const readManifest = () => JSON.parse(readFileSync(MANIFEST, "utf8"));
export const writeManifest = (entries) => writeFileSync(MANIFEST, `${JSON.stringify(entries, null, 2)}\n`);

async function fetchLive(projectRef, token) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: "select version, name, statements from supabase_migrations.schema_migrations order by version",
    }),
  });
  if (!response.ok) throw new Error(`Supabase Management API answered ${response.status}: ${await response.text()}`);
  return fromAppliedRows(await response.json());
}

async function main() {
  const args = new Map(
    process.argv.slice(2).map((arg) => {
      const [key, value = "true"] = arg.replace(/^--/, "").split("=");
      return [key, value];
    }),
  );
  const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_REF: projectRef } = process.env;
  const repo = readRepoMigrations();
  let live = null;
  if (args.has("from")) live = fromAppliedRows(JSON.parse(readFileSync(args.get("from"), "utf8")));
  else if (token && projectRef) live = await fetchLive(projectRef, token);

  if (args.has("write-manifest")) {
    if (!live)
      throw new Error("--write-manifest needs --from=<rows.json> or SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF");
    writeManifest(live);
    console.log(`wrote supabase/applied-migrations.json (${live.length} applied migrations)`);
    return;
  }

  let failed = false;
  const report = (label, applied) => {
    const { problems, pending } = compareMigrations(repo, applied);
    for (const problem of problems) console.error(`FAIL ${label}: ${problem}`);
    for (const entry of pending) console.log(`pending ${entry.version}_${entry.name}.sql (not applied yet)`);
    if (!problems.length) console.log(`ok   supabase/migrations matches ${label} (${applied.length} applied)`);
    failed ||= problems.length > 0;
  };
  report("supabase/applied-migrations.json", readManifest());
  if (live) report("the live project", live);
  else console.log("skip live check: set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF to compare with the project");
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
