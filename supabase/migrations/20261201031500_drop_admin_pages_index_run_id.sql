-- The admin page that called public.admin_pages(text) was removed. The function is security definer and
-- was executable by every signed-in user, so drop it rather than leave it reachable through the API.
drop function if exists public.admin_pages(text);

-- page_measurements is filtered and joined by run, and the foreign key had no index.
create index if not exists page_measurements_run_id_idx
  on plume_private.page_measurements (run_id);
