-- Manual rollback only; never run automatically. Disable GARCILOGA_SUITE_MODULES_ENABLED
-- and revert app code first. Export new grants, assignments and audit before cleanup.
-- Original catalog rows, prices, account_addons and organization_contracts are retained.
begin;
drop function public.suite_module_access(uuid,text,uuid);
drop function public.suite_save_product(uuid,uuid,jsonb);
drop function public.suite_grant_module(uuid,uuid,text,uuid,uuid,integer,timestamptz,boolean,text);
drop function public.suite_assign_module_seat(uuid,uuid,uuid,text,uuid,boolean);
drop function public.suite_set_plan_module(uuid,uuid,text,text,boolean);
drop table public.organization_addon_seats;
drop table public.organization_addons;
drop table public.plan_addon_inclusions;
drop table public.addon_module_features;
drop table public.suite_module_audit;
-- Additive catalog fields and grant_source deliberately remain to preserve grant
-- provenance. Any subsequent removal requires an exported, reviewed data migration.
commit;
