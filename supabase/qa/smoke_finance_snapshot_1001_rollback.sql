-- QA ONLY, read/write synthetic finance fixtures rolled back in the same transaction.
-- Validates the one-statement snapshot RPCs used by the finance Next.js pages.
BEGIN;
SET LOCAL statement_timeout='25s';
DO $snapshot_verify$
DECLARE
 qa_actor uuid;
 entries jsonb;
 obligations jsonb;
 mismatches integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.finance_entries LIMIT 1)
 OR EXISTS(SELECT 1 FROM public.finance_obligations LIMIT 1)
 THEN RAISE EXCEPTION 'QA_FINANCE_LEDGER_NOT_EMPTY'; END IF;
 SELECT id INTO qa_actor FROM public.profiles WHERE status='active' ORDER BY created_at LIMIT 1;
 IF qa_actor IS NULL THEN RAISE EXCEPTION 'QA_ACTOR_UNAVAILABLE'; END IF;
 INSERT INTO public.finance_entries(operation_date,kind,description,amount_net,iva_rate,iva_amount,
   iva_creditable,retention_code,withheld_isr,withheld_iva,created_by,request_key)
 SELECT current_date,'income','QA snapshot synthetic '||n,100,0,0,false,'none',0,0,qa_actor,gen_random_uuid()
 FROM generate_series(1,1001) n;
 INSERT INTO public.finance_obligations(direction,counterparty,description,amount_total,due_date,created_by,request_key)
 SELECT 'receivable','QA snapshot counterpart','QA snapshot obligation '||n,10,current_date+7,qa_actor,gen_random_uuid()
 FROM generate_series(1,1001) n;
 entries:=public.finance_entries_consistent_snapshot(to_char(current_date,'YYYY-MM'));
 obligations:=public.finance_obligations_consistent_snapshot();
 IF jsonb_typeof(entries)<>'array' OR jsonb_array_length(entries)<>1001
 OR jsonb_typeof(obligations)<>'array' OR jsonb_array_length(obligations)<>1001
 THEN RAISE EXCEPTION 'QA_SNAPSHOT_INCOMPLETE'; END IF;
 IF (SELECT sum((value->>'amount_net')::numeric) FROM jsonb_array_elements(entries))<>100100
 OR (SELECT sum((value->>'amount_total')::numeric) FROM jsonb_array_elements(obligations))<>10010
 THEN RAISE EXCEPTION 'QA_SNAPSHOT_TOTAL_INCORRECT'; END IF;
 SELECT count(*) INTO mismatches FROM (
  SELECT value->>'id' AS id,lag(value->>'id') OVER () AS previous_id,
         value->>'operation_date' AS d,lag(value->>'operation_date') OVER () AS prev_d
  FROM jsonb_array_elements(entries)) x
 WHERE previous_id IS NOT NULL AND (d>prev_d OR (d=prev_d AND id>previous_id));
 IF mismatches<>0 THEN RAISE EXCEPTION 'QA_SNAPSHOT_ORDER_UNSTABLE'; END IF;
 IF has_function_privilege('anon','public.finance_entries_consistent_snapshot(text)','EXECUTE')
 OR has_function_privilege('authenticated','public.finance_entries_consistent_snapshot(text)','EXECUTE')
 OR has_function_privilege('anon','public.finance_obligations_consistent_snapshot()','EXECUTE')
 OR has_function_privilege('authenticated','public.finance_obligations_consistent_snapshot()','EXECUTE')
 THEN RAISE EXCEPTION 'QA_SNAPSHOT_PRIVILEGE_LEAK'; END IF;
END $snapshot_verify$;
ROLLBACK;
SELECT jsonb_build_object(
 'entries_left',(SELECT count(*) FROM public.finance_entries),
 'obligations_left',(SELECT count(*) FROM public.finance_obligations),
 'payments_left',(SELECT count(*) FROM public.finance_obligation_payments),
 'financial_audit_left',(SELECT count(*) FROM public.admin_audit_log WHERE action LIKE 'finance_%')
) AS qa_snapshot_rollback;
