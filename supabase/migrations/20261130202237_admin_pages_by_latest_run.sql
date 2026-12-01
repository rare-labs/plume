create or replace function public.admin_pages(site text)
returns table (url text, role text, bytes bigint, ok boolean)
language plpgsql
security definer
set search_path = plume_private, public
as $$
declare
  caller text := lower(coalesce(auth.jwt() ->> 'email', ''));
  latest uuid;
begin
  if caller = '' or not exists (select 1 from plume_private.admins a where lower(a.email) = caller) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select id into latest from plume_private.runs order by measured_at desc limit 1;
  return query
    select p.url, p.role, p.bytes, p.ok
    from plume_private.page_measurements p
    where p.run_id = latest and p.site_slug = site
    order by p.role, p.bytes desc nulls last;
end;
$$;

revoke all on function public.admin_pages(text) from public, anon;
grant execute on function public.admin_pages(text) to authenticated;
