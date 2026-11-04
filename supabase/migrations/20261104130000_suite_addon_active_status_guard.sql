begin;
-- Production has active, paid legacy addons. Do not silently reclassify,
-- deactivate or reject them when introducing suite_managed (default false).
-- New suite-managed products remain owner-gated in suite_save_product,
-- suite_grant_module, suite_module_access and explicit entitlements.
-- This constraint preserves the pre-existing legacy catalog contract.
alter table public.addons drop constraint addons_status_check;
alter table public.addons add constraint addons_status_check
 check(status in ('coming_soon','active'));
commit;
