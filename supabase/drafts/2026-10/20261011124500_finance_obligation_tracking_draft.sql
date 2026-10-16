-- DRAFT ONLY: never apply directly to production; review finance RBAC, RLS and fiscal assumptions first.
CREATE TABLE IF NOT EXISTS public.finance_obligations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 direction text NOT NULL CHECK (direction IN ('receivable','payable')),
 counterparty text NOT NULL CHECK (length(trim(counterparty)) BETWEEN 2 AND 140),
 description text NOT NULL CHECK (length(trim(description)) BETWEEN 3 AND 240),
 amount_total numeric(14,2) NOT NULL CHECK (amount_total > 0 AND amount_total <= 9999999999),
 amount_paid numeric(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0 AND amount_paid <= amount_total),
 due_date date NOT NULL,
 request_key uuid NOT NULL UNIQUE,
 state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','cancelled')),
 created_by uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_obligations_due_idx ON public.finance_obligations(due_date, direction)
 WHERE state='open';
CREATE TABLE IF NOT EXISTS public.finance_obligation_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 obligation_id uuid NOT NULL REFERENCES public.finance_obligations(id) ON DELETE RESTRICT,
 amount numeric(14,2) NOT NULL CHECK (amount > 0),
 paid_on date NOT NULL,
 request_key uuid NOT NULL UNIQUE,
 recorded_by uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_payments_obligation_idx ON public.finance_obligation_payments(obligation_id,created_at);
ALTER TABLE public.finance_obligations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_obligation_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_obligations FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.finance_obligation_payments FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.finance_obligations TO service_role;
GRANT SELECT,INSERT ON public.finance_obligation_payments TO service_role;

-- Atomic partial payment, row lock and server-generated idempotency key.
-- SECURITY INVOKER + service_role-only EXECUTE; API must separately enforce finance.write.
CREATE OR REPLACE FUNCTION public.finance_record_manual_payment(
 p_obligation uuid,p_amount numeric,p_paid_on date,p_actor uuid,p_request_key uuid)
RETURNS TABLE(obligation_id uuid, paid_total numeric, remaining numeric)
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
 row_data public.finance_obligations%ROWTYPE;
 existing_payment public.finance_obligation_payments%ROWTYPE;
BEGIN
 IF p_obligation IS NULL OR p_actor IS NULL OR p_request_key IS NULL
    OR p_paid_on IS NULL OR p_amount IS NULL OR p_amount <= 0
    OR p_amount <> trunc(p_amount,2) THEN
  RAISE EXCEPTION 'INVALID_PAYMENT' USING ERRCODE = '22023';
 END IF;
 SELECT * INTO row_data FROM public.finance_obligations
 WHERE id=p_obligation AND state='open' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'OBLIGATION_NOT_FOUND' USING ERRCODE='22023'; END IF;
 -- An idempotency key identifies one immutable payment request, not just an obligation.
 -- Refuse replays with a changed amount, date, actor or obligation.
 SELECT * INTO existing_payment FROM public.finance_obligation_payments
 WHERE request_key=p_request_key;
 IF FOUND THEN
  IF existing_payment.obligation_id <> p_obligation
     OR existing_payment.amount <> p_amount
     OR existing_payment.paid_on <> p_paid_on
     OR existing_payment.recorded_by <> p_actor THEN
    RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE='23505';
  END IF;
  RETURN QUERY SELECT row_data.id,row_data.amount_paid,row_data.amount_total-row_data.amount_paid;
  RETURN;
 END IF;
 IF row_data.amount_paid+p_amount > row_data.amount_total THEN
  RAISE EXCEPTION 'EXCEEDS_BALANCE' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.finance_obligation_payments(obligation_id,amount,paid_on,request_key,recorded_by)
 VALUES(p_obligation,p_amount,p_paid_on,p_request_key,p_actor);
 UPDATE public.finance_obligations SET amount_paid=amount_paid+p_amount,updated_at=now()
 WHERE id=p_obligation;
 INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES(p_actor,'finance_obligation_payment','finance_obligation',p_obligation::text,
 jsonb_build_object('payment',p_amount,'paid_on',p_paid_on,'idempotency_key',p_request_key));
 RETURN QUERY SELECT row_data.id,row_data.amount_paid+p_amount,row_data.amount_total-row_data.amount_paid-p_amount;
END $$;
REVOKE ALL ON FUNCTION public.finance_record_manual_payment(uuid,numeric,date,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_record_manual_payment(uuid,numeric,date,uuid,uuid) TO service_role;

-- BEGIN additional DRAFT hardening: obligation creation and audit are one transaction.
-- Remove the obsolete non-idempotent overload to prevent accidental duplicate creation.
DROP FUNCTION IF EXISTS public.finance_create_manual_obligation(text,text,text,numeric,date,uuid);
CREATE OR REPLACE FUNCTION public.finance_create_manual_obligation(
 p_direction text,p_counterparty text,p_description text,p_amount_total numeric,
 p_due_date date,p_actor uuid,p_request_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE v_obligation uuid;
DECLARE previous_obligation public.finance_obligations%ROWTYPE;
BEGIN
 IF p_actor IS NULL OR p_request_key IS NULL THEN
  RAISE EXCEPTION 'ACTOR_OR_KEY_REQUIRED' USING ERRCODE='22023';
 END IF;
 -- Replays of the same form are serialized, including across server instances.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('finance_obligation:'||p_request_key::text,105));
 SELECT * INTO previous_obligation FROM public.finance_obligations
 WHERE request_key=p_request_key;
 IF FOUND THEN
  -- The mutable payment balance and state do not change what was originally created.
  IF ROW(previous_obligation.direction,previous_obligation.counterparty,
        previous_obligation.description,previous_obligation.amount_total,
        previous_obligation.due_date,previous_obligation.created_by)
     IS DISTINCT FROM
     ROW(p_direction,p_counterparty,p_description,p_amount_total,p_due_date,p_actor) THEN
   RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE='23505';
  END IF;
  RETURN previous_obligation.id;
 END IF;
 INSERT INTO public.finance_obligations
  (direction,counterparty,description,amount_total,due_date,created_by,request_key)
 VALUES (p_direction,p_counterparty,p_description,p_amount_total,p_due_date,p_actor,p_request_key)
 RETURNING id INTO v_obligation;
 INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES (p_actor,'finance_obligation_created','finance_obligation',v_obligation::text,
   jsonb_build_object('direction',p_direction,'amount_total',p_amount_total,
                      'due_date',p_due_date,'idempotency_key',p_request_key));
 RETURN v_obligation;
END $$;
REVOKE ALL ON FUNCTION public.finance_create_manual_obligation(text,text,text,numeric,date,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_create_manual_obligation(text,text,text,numeric,date,uuid,uuid) TO service_role;
