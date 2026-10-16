-- QA ONLY. Migration additive to the empty QA ledger; guarded against other databases.
DO $qa_guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261016022055')
 OR to_regclass('public.finance_obligations') IS NULL
 THEN RAISE EXCEPTION 'QA_FINANCE_FOUNDATION_REQUIRED' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.finance_obligations LIMIT 1)
 THEN RAISE EXCEPTION 'QA_OBLIGATIONS_NOT_EMPTY_REVIEW_MIGRATION' USING ERRCODE='23514'; END IF;
 IF to_regprocedure('public.finance_create_manual_obligation(text,text,text,numeric,date,uuid)') IS NULL
 THEN RAISE EXCEPTION 'OLD_OBLIGATION_RPC_MISSING' USING ERRCODE='22023'; END IF;
END $qa_guard$;
ALTER TABLE public.finance_obligations ADD COLUMN request_key uuid NOT NULL;
ALTER TABLE public.finance_obligations ADD CONSTRAINT finance_obligations_request_key_unique UNIQUE(request_key);
-- Reject legacy non-idempotent invocation.
DROP FUNCTION IF EXISTS public.finance_create_manual_obligation(text,text,text,numeric,date,uuid);
CREATE OR REPLACE FUNCTION public.finance_create_manual_obligation(
 p_direction text,p_counterparty text,p_description text,p_amount_total numeric,
 p_due_date date,p_actor uuid,p_request_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE v_obligation uuid;
DECLARE previous_obligation public.finance_obligations%ROWTYPE;
BEGIN
 IF p_actor IS NULL OR p_request_key IS NULL
 THEN RAISE EXCEPTION 'ACTOR_OR_KEY_REQUIRED' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_key::text,105));
 SELECT * INTO previous_obligation FROM public.finance_obligations WHERE request_key=p_request_key;
 IF FOUND THEN
  -- Mutable state and amount_paid do not affect a retry of the original creation.
  IF ROW(previous_obligation.direction,previous_obligation.counterparty,
     previous_obligation.description,previous_obligation.amount_total,
     previous_obligation.due_date,previous_obligation.created_by)
   IS DISTINCT FROM
     ROW(p_direction,p_counterparty,p_description,p_amount_total,p_due_date,p_actor)
  THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE='23505'; END IF;
  RETURN previous_obligation.id;
 END IF;
 INSERT INTO public.finance_obligations(direction,counterparty,description,amount_total,due_date,created_by,request_key)
 VALUES(p_direction,p_counterparty,p_description,p_amount_total,p_due_date,p_actor,p_request_key)
 RETURNING id INTO v_obligation;
 INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES(p_actor,'finance_obligation_created','finance_obligation',v_obligation::text,
   jsonb_build_object('direction',p_direction,'amount_total',p_amount_total,
     'due_date',p_due_date,'idempotency_key',p_request_key));
 RETURN v_obligation;
END $$;

REVOKE ALL ON FUNCTION public.finance_create_manual_obligation(text,text,text,numeric,date,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_create_manual_obligation(text,text,text,numeric,date,uuid,uuid) TO service_role;
