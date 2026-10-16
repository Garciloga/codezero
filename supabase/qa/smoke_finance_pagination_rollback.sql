-- QA ONLY: exercise stable 500-row pagination over 1001 synthetic records.
-- Direct SQL fixtures deliberately bypass route audit and are always rolled back.
BEGIN;
SET LOCAL statement_timeout='25s';
DO $qa_pages$
DECLARE actor uuid;qty integer;unique_qty integer;sum_value numeric;
BEGIN
 IF EXISTS(SELECT 1 FROM public.finance_entries LIMIT 1)
 OR EXISTS(SELECT 1 FROM public.finance_obligations LIMIT 1)
 THEN RAISE EXCEPTION 'QA_PAGINATION_REQUIRES_EMPTY_LEDGER'; END IF;
 SELECT id INTO actor FROM public.profiles WHERE status='active' ORDER BY created_at LIMIT 1;
 IF actor IS NULL THEN RAISE EXCEPTION 'QA_PAGINATION_ACTOR_MISSING'; END IF;
 INSERT INTO public.finance_entries(operation_date,kind,description,amount_net,iva_rate,iva_amount,
 iva_creditable,retention_code,withheld_isr,withheld_iva,created_by,request_key)
 SELECT current_date,'income','QA synthetic entry '||g,100,0,0,false,'none',0,0,actor,gen_random_uuid()
 FROM generate_series(1,1001) AS g;
 INSERT INTO public.finance_obligations(direction,counterparty,description,amount_total,due_date,created_by,request_key)
 SELECT 'receivable','QA synthetic counterparty','QA synthetic obligation '||g,10,current_date+7,actor,gen_random_uuid()
 FROM generate_series(1,1001) AS g;
 WITH ordered AS (
  SELECT id,amount_net,row_number() OVER(ORDER BY operation_date DESC,id DESC) AS rn
  FROM public.finance_entries WHERE operation_date=current_date),
 all_pages AS (
  SELECT id,amount_net FROM ordered WHERE rn BETWEEN 1 AND 500
  UNION ALL SELECT id,amount_net FROM ordered WHERE rn BETWEEN 501 AND 1000
  UNION ALL SELECT id,amount_net FROM ordered WHERE rn BETWEEN 1001 AND 1500)
 SELECT count(*),count(DISTINCT id),sum(amount_net) INTO qty,unique_qty,sum_value FROM all_pages;
 IF qty<>1001 OR unique_qty<>1001 OR sum_value<>100100
 THEN RAISE EXCEPTION 'ENTRY_PAGINATION_UNSAFE % % %',qty,unique_qty,sum_value; END IF;
 WITH ordered AS (
  SELECT id,amount_total,row_number() OVER(ORDER BY due_date ASC,id ASC) AS rn
  FROM public.finance_obligations),
 all_pages AS (
  SELECT id,amount_total FROM ordered WHERE rn BETWEEN 1 AND 500
  UNION ALL SELECT id,amount_total FROM ordered WHERE rn BETWEEN 501 AND 1000
  UNION ALL SELECT id,amount_total FROM ordered WHERE rn BETWEEN 1001 AND 1500)
 SELECT count(*),count(DISTINCT id),sum(amount_total) INTO qty,unique_qty,sum_value FROM all_pages;
 IF qty<>1001 OR unique_qty<>1001 OR sum_value<>10010
 THEN RAISE EXCEPTION 'OBLIGATION_PAGINATION_UNSAFE % % %',qty,unique_qty,sum_value; END IF;
END $qa_pages$;
ROLLBACK;
SELECT jsonb_build_object(
 'entry_rows_after_rollback',(select count(*) from public.finance_entries),
 'obligation_rows_after_rollback',(select count(*) from public.finance_obligations),
 'finance_audit_rows_after_rollback',(select count(*) from public.admin_audit_log where action like 'finance_%')
) AS qa_pagination_rolled_back;
