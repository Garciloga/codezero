-- Garciloga Zona #76 | reproducible QA-only metadata/security gate
-- Source snapshot: release/zona-de-abordaje-20261013 @ 32d0dc8bf9e4dd1e32448e10d51c1855ea578a85
-- Intended database: Supabase garciloga-qa (lfbviwinvgcydgcpfezp). SELECT only; no DDL/DML.
-- No personal data, keys, privileges escalation, HTTP calls or persistent changes.
-- DO NOT count these checks toward authenticated E2E 0/35. This does not prove per-row tenant isolation.
WITH gates AS (
  SELECT 'F5 ticket columns' AS gate,
    (SELECT count(*)=4 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='support_tickets'
     AND column_name IN ('affected_module','evidence_path','client_request_id','request_fingerprint')) AS passed
  UNION ALL SELECT 'F5 RPC restricted',
    (SELECT coalesce(bool_and(
       NOT has_function_privilege('anon',p.oid,'EXECUTE')
       AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
       AND has_function_privilege('service_role',p.oid,'EXECUTE')),false)
     FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE p.proname='mutate_support_ticket' AND n.nspname='public')
  UNION ALL SELECT 'F6 invitation RPC present',
    (SELECT count(*)>0 FROM pg_proc WHERE proname='platform_complete_staff_invitation')
  UNION ALL SELECT 'F6 staff change RPC present',
    (SELECT count(*)>0 FROM pg_proc WHERE proname='platform_apply_staff_change')
  UNION ALL SELECT 'F8 outbox RLS',
    (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.notification_email_outbox'))
  UNION ALL SELECT 'F8 outbox RLS policies deny SELECT',
    (SELECT NOT EXISTS (SELECT 1 FROM pg_policies
     WHERE schemaname='public' AND tablename='notification_email_outbox'
       AND cmd IN ('SELECT','ALL')))
  UNION ALL SELECT 'F8 seven auxiliary tables RLS',
    (SELECT count(*)=7 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND c.relkind='r'
       AND c.relname IN ('notification_email_daily_quota','notification_email_events',
         'notification_email_preferences','notification_email_quota_reservations',
         'notification_email_receipts','notification_email_suppressions',
         'notification_email_templates') AND c.relrowsecurity)
  UNION ALL SELECT 'F8 preferences RLS',
    (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.notification_email_preferences'))
  UNION ALL SELECT 'F8 outbox unique event index',
    (SELECT count(*)>0 FROM pg_indexes
     WHERE schemaname='public' AND tablename='notification_email_outbox'
       AND indexdef ILIKE '%unique%' AND indexdef ILIKE '%event_key%')
  UNION ALL SELECT 'F9 forced RLS',
    (SELECT relrowsecurity AND relforcerowsecurity
     FROM pg_class WHERE oid=to_regclass('public.bi_daily_metrics_v1'))
  UNION ALL SELECT 'F9 invoker view',
    (SELECT coalesce(reloptions @> ARRAY['security_invoker=true'],false)
     FROM pg_class WHERE oid=to_regclass('public.organization_bi_daily_v1'))
  UNION ALL SELECT 'F9 BI no anon SELECT',
    (SELECT NOT has_table_privilege('anon','public.bi_daily_metrics_v1','SELECT'))
  UNION ALL SELECT 'F9 BI no client writes',
    (SELECT NOT(
       has_table_privilege('authenticated','public.bi_daily_metrics_v1','INSERT')
       OR has_table_privilege('authenticated','public.bi_daily_metrics_v1','UPDATE')
       OR has_table_privilege('authenticated','public.bi_daily_metrics_v1','DELETE')))
)
SELECT gate, CASE WHEN coalesce(passed,false) THEN 'PASS' ELSE 'FAIL' END AS result,
       count(*) OVER () AS total_checks,
       count(*) FILTER (WHERE coalesce(passed,false)) OVER () AS passed_checks,
       count(*) FILTER (WHERE NOT coalesce(passed,false)) OVER () AS failed_checks
FROM gates ORDER BY gate;
