-- Read-only production post-install verification. No synthetic orders.
select
 (select count(*) from codezero_private.pricing_v21_live_prices) as prices,
 (select count(*) from codezero_private.pricing_v21_live_prices where enabled) as enabled_prices,
 (select count(*) from codezero_private.pricing_v21_live_module_rules) as plan_module_rules,
 (select count(*) from codezero_private.pricing_v21_live_module_rules where certified) as certified_rules,
 (select activation_enabled from codezero_private.pricing_v21_live_release where singleton) as release_enabled,
 (select count(*) from codezero_private.pricing_v21_live_orders) as orders,
 (select count(*) from codezero_private.pricing_v21_live_receipts) as receipts,
 (select count(*) from codezero_private.pricing_v21_live_licenses) as licenses,
 (select count(*) from codezero_private.pricing_v21_live_seats) as assigned_seats,
 (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='codezero_private' and c.relname in ('pricing_v21_live_release','pricing_v21_live_prices','pricing_v21_live_module_rules','pricing_v21_live_orders','pricing_v21_live_receipts','pricing_v21_live_licenses','pricing_v21_live_seats') and c.relrowsecurity) as rls_tables,
 (select count(*) from unnest(array['anon','authenticated','service_role','authenticator']) r cross join unnest(array['codezero_private.pricing_v21_live_activate(text)','codezero_private.pricing_v21_live_assign(uuid,uuid,uuid,boolean)','codezero_private.pricing_v21_live_has_access(uuid,uuid,text)']) f where has_function_privilege(r,f,'EXECUTE')) as application_execute_grants,
 (select md5(pg_get_functiondef('codezero_private.org_module_access(uuid,uuid,text)'::regprocedure))) as legacy_access_hash;