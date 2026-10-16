-- Read-only QA post-installation invariants. No user/ledger data is selected.
DO $finance_verify$
DECLARE
 expected_tables text[]:=ARRAY['admin_audit_log','finance_entries','finance_obligations','finance_obligation_payments','platform_staff','platform_staff_role_grants','platform_permission_overrides'];
 table_name text;
 role_name text;
 row_level_security boolean;
BEGIN
 FOR table_name IN SELECT unnest(expected_tables) LOOP
  SELECT c.relrowsecurity INTO row_level_security
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname=table_name AND c.relkind IN ('r','p');
  IF row_level_security IS DISTINCT FROM true
  THEN RAISE EXCEPTION 'FINANCE_RLS_MISSING_ON_%',table_name; END IF;
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_table_privilege(role_name,format('public.%I',table_name),'SELECT')
   OR has_table_privilege(role_name,format('public.%I',table_name),'INSERT')
   OR has_table_privilege(role_name,format('public.%I',table_name),'UPDATE')
   OR has_table_privilege(role_name,format('public.%I',table_name),'DELETE')
   THEN RAISE EXCEPTION 'FINANCE_ROLE_LEAK_%_%',role_name,table_name; END IF;
  END LOOP;
 END LOOP;
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns col WHERE col.table_schema='public' AND col.table_name='profiles' AND col.column_name='deleted_at' AND col.udt_name='timestamptz')
 THEN RAISE EXCEPTION 'PROFILES_DELETED_AT_MISSING'; END IF;
 IF NOT has_function_privilege('service_role','public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.finance_record_manual_payment(uuid,numeric,date,uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.finance_create_manual_obligation(text,text,text,numeric,date,uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'FINANCE_RPC_SERVICE_GRANT_MISSING'; END IF;
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF has_function_privilege(role_name,'public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid,uuid)','EXECUTE')
  OR has_function_privilege(role_name,'public.finance_record_manual_payment(uuid,numeric,date,uuid,uuid)','EXECUTE')
  OR has_function_privilege(role_name,'public.finance_create_manual_obligation(text,text,text,numeric,date,uuid,uuid)','EXECUTE')
  THEN RAISE EXCEPTION 'FINANCE_RPC_CLIENT_EXECUTE_%',role_name; END IF;
 END LOOP;
 IF to_regprocedure('public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid)') IS NOT NULL
 OR to_regprocedure('public.finance_create_manual_obligation(text,text,text,numeric,date,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'LEGACY_NON_IDEMPOTENT_FINANCE_RPC_EXPOSED'; END IF;
 IF NOT has_function_privilege('service_role','public.finance_entries_consistent_snapshot(text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.finance_obligations_consistent_snapshot()','EXECUTE')
 OR has_function_privilege('authenticated','public.finance_entries_consistent_snapshot(text)','EXECUTE')
 OR has_function_privilege('authenticated','public.finance_obligations_consistent_snapshot()','EXECUTE')
 OR has_function_privilege('anon','public.finance_entries_consistent_snapshot(text)','EXECUTE')
 OR has_function_privilege('anon','public.finance_obligations_consistent_snapshot()','EXECUTE')
 THEN RAISE EXCEPTION 'FINANCE_SNAPSHOT_GRANT_ERROR'; END IF;
END
$finance_verify$;
SELECT jsonb_build_object(
  'finance_tables',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('admin_audit_log','finance_entries','finance_obligations','finance_obligation_payments','platform_staff','platform_staff_role_grants','platform_permission_overrides') AND c.relkind='r'),
  'old_rpc_absent',to_regprocedure('public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid)') IS NULL,
  'new_rpc_present',to_regprocedure('public.finance_create_manual_entry(date,text,text,numeric,numeric,numeric,boolean,text,numeric,numeric,uuid,uuid)') IS NOT NULL,
  'obligation_rpc_present',to_regprocedure('public.finance_create_manual_obligation(text,text,text,numeric,date,uuid,uuid)') IS NOT NULL,
  'snapshot_rpc_count',(SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('finance_entries_consistent_snapshot','finance_obligations_consistent_snapshot') AND p.provolatile='s' AND p.prosecdef=false)
) AS qa_finance_readiness;
