// Writes an INSERT into plume_private.raw_crawls for a raw crawl file, to run with the service role
// (SQL editor or psql) once migration 20261201031600_raw_crawls is applied. Re-running is a no-op.
//   node measure/raw-to-sql.mjs [data/raw/crawl-plv1.json] > raw-crawl.sql
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const path = process.argv[2] ?? "data/raw/crawl-plv1.json";
const text = readFileSync(path, "utf8");
const crawl = JSON.parse(text);
const times = crawl.sites
  .flatMap((site) => site.pages ?? [])
  .flatMap((page) => Object.values(page.profiles ?? {}))
  .flatMap((profile) => profile.passes ?? [])
  .map((pass) => pass.measuredAt)
  .filter(Boolean)
  .sort();
const regions = [
  ...new Set(
    crawl.sites.flatMap((site) =>
      (site.pages ?? []).flatMap((page) =>
        Object.values(page.profiles ?? {}).flatMap((profile) => (profile.passes ?? []).map((pass) => pass.region)),
      ),
    ),
  ),
].filter(Boolean);

const tag = `raw_${randomBytes(6).toString("hex")}`;
const literal = (value) => (value == null ? "null" : `'${String(value).replaceAll("'", "''")}'`);
process.stdout.write(
  `insert into plume_private.raw_crawls (protocol, region, measured_from, measured_to, sha256, raw)
values (${literal(crawl.protocol)}, ${literal(regions.join(",") || "unknown")}, ${literal(times[0])}, ${literal(times.at(-1))}, ${literal(createHash("sha256").update(text).digest("hex"))}, $${tag}$${text}$${tag}$::jsonb)
on conflict (sha256) do nothing;
`,
);
