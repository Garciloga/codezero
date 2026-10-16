-- QA-only adversarial privileges with real Postgres roles, no application users or persisted changes.
BEGIN;
SET LOCAL statement_timeout='15s';
SET LOCAL ROLE authenticated;
DO $deny_authenticated$
DECLARE refused boolean:=false; rpc_refused boolean:=false;
BEGIN
 BEGIN
   PERFORM * FROM public.finance_entries LIMIT 1;
 EXCEPTION WHEN insufficient_privilege THEN refused:=true;
 END;
 IF NOT refused THEN RAISE EXCEPTION 'AUTHENTICATED_DIRECT_FINANCE_READ_ALLOWED'; END IF;
 BEGIN
   PERFORM public.finance_entries_consistent_snapshot('2026-10');
 EXCEPTION WHEN insufficient_privilege THEN rpc_refused:=true;
 END;
 IF NOT rpc_refused THEN RAISE EXCEPTION 'AUTHENTICATED_SNAPSHOT_EXEC_ALLOWED'; END IF;
END $deny_authenticated$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $deny_anon$
DECLARE refused boolean:=false; rpc_refused boolean:=false;
BEGIN
 BEGIN
   PERFORM * FROM public.finance_obligations LIMIT 1;
 EXCEPTION WHEN insufficient_privilege THEN refused:=true;
 END;
 IF NOT refused THEN RAISE EXCEPTION 'ANON_DIRECT_FINANCE_READ_ALLOWED'; END IF;
 BEGIN
   PERFORM public.finance_obligations_consistent_snapshot();
 EXCEPTION WHEN insufficient_privilege THEN rpc_refused:=true;
 END;
 IF NOT rpc_refused THEN RAISE EXCEPTION 'ANON_SNAPSHOT_EXEC_ALLOWED'; END IF;
END $deny_anon$;
RESET ROLE;
ROLLBACK;
SELECT 'REAL_POSTGRES_FINANCE_ROLE_DENIAL_PASS' AS qa_result;
