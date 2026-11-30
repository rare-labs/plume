-- Private measurement history. Not part of the public site.
-- The measure job writes with the service role. The public site does not read these tables.

create schema if not exists plume_private;

revoke all on schema plume_private from public, anon, authenticated;
grant usage on schema plume_private to service_role;

create table plume_private.runs (
  id uuid primary key default gen_random_uuid(),
  measured_at timestamptz not null default now(),
  co2js_version text not null,
  note text
);

create table plume_private.page_measurements (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references plume_private.runs (id) on delete cascade,
  site_slug text not null,
  url text not null,
  role text not null,
  bytes bigint,
  ok boolean not null,
  created_at timestamptz not null default now()
);

create index page_measurements_site_measured_idx
  on plume_private.page_measurements (site_slug, created_at desc);

alter table plume_private.runs enable row level security;
alter table plume_private.page_measurements enable row level security;

revoke all on table plume_private.runs from public, anon, authenticated;
revoke all on table plume_private.page_measurements from public, anon, authenticated;
grant select, insert on table plume_private.runs to service_role;
grant select, insert on table plume_private.page_measurements to service_role;
