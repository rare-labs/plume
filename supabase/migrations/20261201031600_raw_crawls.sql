-- Raw PLv1 crawl output (data/raw/crawl-plv1.json), kept so published numbers can be recomputed.
-- Private: only the service role reads or writes it. The public site never reads it.
create table if not exists plume_private.raw_crawls (
  id uuid primary key default gen_random_uuid(),
  protocol text not null,
  region text not null,
  measured_from timestamptz,
  measured_to timestamptz,
  sha256 text not null unique,
  raw jsonb not null,
  created_at timestamptz not null default now()
);

alter table plume_private.raw_crawls enable row level security;
revoke all on table plume_private.raw_crawls from public, anon, authenticated;
grant select, insert on table plume_private.raw_crawls to service_role;
