-- Extends the history tables from 20261130201024_measurement_history.
-- A nightly crawl inserts one run and its passes. Nothing in these tables is updated or deleted.
-- Existing rows are backfilled once, below, before the trigger that rejects later changes.

alter table plume_private.runs
  add column if not exists started_at timestamptz,
  add column if not exists finished_at timestamptz,
  add column if not exists protocol text,
  add column if not exists git_sha text,
  add column if not exists status text;

update plume_private.runs
set
  started_at = coalesce(started_at, measured_at),
  status = coalesce(status, 'ok')
where started_at is null or status is null;

alter table plume_private.runs
  alter column started_at set not null,
  alter column status set not null;

alter table plume_private.runs drop constraint if exists runs_status_check;
alter table plume_private.runs
  add constraint runs_status_check check (status in ('ok', 'failed'));

alter table plume_private.page_measurements
  add column if not exists pass_index integer,
  add column if not exists requests integer,
  add column if not exists timings jsonb,
  add column if not exists value_status text,
  add column if not exists value_source text,
  add column if not exists excluded boolean not null default false,
  add column if not exists excluded_reason text,
  add column if not exists profile text;

alter table plume_private.page_measurements drop constraint if exists page_measurements_value_status_check;
alter table plume_private.page_measurements
  add constraint page_measurements_value_status_check
  check (value_status is null or value_status in ('measured', 'modelled', 'assumed'));

create index if not exists runs_started_at_idx
  on plume_private.runs (started_at desc);

create index if not exists page_measurements_org_time_idx
  on plume_private.page_measurements (site_slug, created_at desc);

create index if not exists page_measurements_org_profile_time_idx
  on plume_private.page_measurements (site_slug, profile, created_at desc);

alter table plume_private.runs enable row level security;
alter table plume_private.page_measurements enable row level security;

revoke all on table plume_private.runs from public, anon, authenticated;
revoke all on table plume_private.page_measurements from public, anon, authenticated;
revoke update, delete, truncate on table plume_private.runs from public, anon, authenticated, service_role;
revoke update, delete, truncate on table plume_private.page_measurements from public, anon, authenticated, service_role;
grant select, insert on table plume_private.runs to service_role;
grant select, insert on table plume_private.page_measurements to service_role;

create or replace function plume_private.reject_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception '% is append-only', tg_table_schema || '.' || tg_table_name
    using errcode = '55000';
end;
$$;

revoke all on function plume_private.reject_mutation() from public, anon, authenticated;
grant execute on function plume_private.reject_mutation() to service_role;

drop trigger if exists runs_append_only on plume_private.runs;
create trigger runs_append_only
  before update or delete on plume_private.runs
  for each row execute function plume_private.reject_mutation();

drop trigger if exists page_measurements_append_only on plume_private.page_measurements;
create trigger page_measurements_append_only
  before update or delete on plume_private.page_measurements
  for each row execute function plume_private.reject_mutation();
