begin;
-- Preserve the original default and existing legacy catalog behavior.
-- Only suite-managed products may transition to active.
alter table public.addons drop constraint addons_status_check;
alter table public.addons add constraint addons_status_check
  check(status='coming_soon' or (suite_managed is true and status='active'));
commit;
