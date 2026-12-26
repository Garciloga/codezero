-- QA-only smoke after the three ADDITIVE seat-change migrations.
-- No customer fixtures, no Stripe calls; deliberately invalid NULL inputs
-- must be refused before touching any mutable business table.
-- Run ONLY on isolated garciloga-qa, never production.
DO $qa$
BEGIN
 BEGIN
  PERFORM public.enterprise_qa_seat_change_submit(
   NULL::uuid,NULL::uuid,NULL::uuid,NULL::integer,
   NULL::uuid,NULL::text,NULL::text,NULL::text,
   NULL::integer,NULL::integer,NULL::timestamptz,NULL::bigint,NULL::uuid
  );
  RAISE EXCEPTION 'QA_SMOKE_FAILURE_UNGUARDED_SUBMIT';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'QA_SEAT_CHANGE_INVALID_REQUEST' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.enterprise_qa_seat_change_decide(
   NULL::uuid,NULL::uuid,NULL::uuid,NULL::uuid,NULL::text,NULL::text
  );
  RAISE EXCEPTION 'QA_SMOKE_FAILURE_UNGUARDED_DECIDE';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'QA_SEAT_CHANGE_REVIEW_INVALID' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.enterprise_qa_seat_test_execution_reserve(
   NULL::uuid,NULL::uuid,NULL::uuid,NULL::integer,
   NULL::uuid,NULL::uuid,NULL::text,NULL::bigint
  );
  RAISE EXCEPTION 'QA_SMOKE_FAILURE_UNGUARDED_RESERVE';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'QA_SEAT_TEST_EXECUTION_INVALID' THEN RAISE; END IF;
 END;
END $qa$;
SELECT 'PASS: three QA-only RPCs reject invalid requests without a payment attempt' AS outcome;
