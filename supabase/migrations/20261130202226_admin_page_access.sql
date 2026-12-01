create table if not exists plume_private.admins (
  email text primary key
);

alter table plume_private.admins enable row level security;
revoke all on table plume_private.admins from public, anon, authenticated;

-- The applied migration inserts the admin's real address; it is withheld from this public repo.
-- scripts/migrations.mjs treats any quoted email and '<admin-email>' as the same value.
insert into plume_private.admins (email) values ('<admin-email>')
on conflict do nothing;

create or replace function public.admin_pages(site text)
returns table (url text, role text, bytes bigint, ok boolean)
language plpgsql
security definer
set search_path = plume_private, public
as $$
declare
  caller text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if caller = '' or not exists (select 1 from plume_private.admins a where lower(a.email) = caller) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.url, p.role, p.bytes, p.ok
    from plume_private.page_measurements p
    where p.site_slug = site
      and p.created_at = (
        select max(p2.created_at) from plume_private.page_measurements p2 where p2.site_slug = site
      )
    order by p.role, p.bytes desc nulls last;
end;
$$;

revoke all on function public.admin_pages(text) from public, anon;
grant execute on function public.admin_pages(text) to authenticated;
