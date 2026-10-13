-- GARCILOGA 4.0 / T02 C — Disposable PostgreSQL/PGlite review schema ONLY.
-- DO NOT PLACE THIS FILE UNDER supabase/migrations, DO NOT APPLY TO PROD.
-- Tables hold no Stripe secrets and use IDs, invoice references and simple counters.
-- Provisioning rows is a privileged action ONLY AFTER verified Stripe Test invoice.
-- Grants and RLS require revalidation in an actual isolated Supabase environment.
BEGIN;

CREATE SCHEMA IF NOT EXISTS codezero_private;

CREATE TABLE codezero_private.billing_quota_cycles (
 user_id uuid NOT NULL,
 subscription_id text NOT NULL CHECK (subscription_id ~ '^sub_[[:alnum:]]+$'),
 period_start timestamptz NOT NULL,
 period_end timestamptz NOT NULL,
 metric text NOT NULL CHECK (metric IN ('exercises','exams','ai_queries','projects')),
 plan_limit integer NOT NULL CHECK (plan_limit >= -1),
 used integer NOT NULL DEFAULT 0 CHECK (used >= 0),
 verified_invoice_id text NOT NULL CHECK (verified_invoice_id ~ '^in_[[:alnum:]]+$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, subscription_id, period_start, metric),
 CHECK (period_end > period_start)
);
CREATE TABLE codezero_private.billing_quota_attempts (
 user_id uuid NOT NULL,
 subscription_id text NOT NULL,
 period_start timestamptz NOT NULL,
 metric text NOT NULL,
 attempt_key text NOT NULL CHECK (length(attempt_key) BETWEEN 8 AND 100),
 request_hash text NOT NULL CHECK (length(request_hash) BETWEEN 1 AND 128),
 amount integer NOT NULL CHECK (amount > 0 AND amount <= 100000),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id,subscription_id,period_start,metric,attempt_key),
 FOREIGN KEY (user_id,subscription_id,period_start,metric)
   REFERENCES codezero_private.billing_quota_cycles(user_id,subscription_id,period_start,metric)
   ON DELETE RESTRICT
);
ALTER TABLE codezero_private.billing_quota_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE codezero_private.billing_quota_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON SCHEMA codezero_private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON codezero_private.billing_quota_cycles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON codezero_private.billing_quota_attempts FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA codezero_private TO service_role;
GRANT SELECT,INSERT,UPDATE ON codezero_private.billing_quota_cycles TO service_role;
GRANT SELECT,INSERT ON codezero_private.billing_quota_attempts TO service_role;

-- Call ONLY from trusted service_role after Auth/tenant and checkout validation.
-- The timestamp uses database time; callers cannot advance billing clocks via inputs.
-- Each cycle + metric row lock serializes competing quota attempts.
CREATE OR REPLACE FUNCTION public.consume_paid_cycle_quota(
 p_user_id uuid, p_subscription_id text, p_period_start timestamptz,
 p_metric text, p_attempt_key text, p_request_hash text, p_amount integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
 v_cycle codezero_private.billing_quota_cycles%ROWTYPE;
 v_attempt codezero_private.billing_quota_attempts%ROWTYPE;
 v_existing boolean;
 v_now timestamptz := clock_timestamp();
BEGIN
 IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000
    OR p_metric NOT IN ('exercises','exams','ai_queries','projects')
    OR length(p_attempt_key) NOT BETWEEN 8 AND 100
    OR length(p_request_hash) NOT BETWEEN 1 AND 128
    OR p_subscription_id IS NULL OR p_period_start IS NULL THEN
   RAISE EXCEPTION 'INVALID_QUOTA_REQUEST';
 END IF;

 SELECT * INTO v_cycle FROM codezero_private.billing_quota_cycles
  WHERE user_id=p_user_id AND subscription_id=p_subscription_id
    AND period_start=p_period_start AND metric=p_metric FOR UPDATE;
 IF NOT FOUND THEN
  RETURN jsonb_build_object('allowed',false,'reason','NO_VERIFIED_CYCLE');
 END IF;
 IF v_now < v_cycle.period_start OR v_now >= v_cycle.period_end THEN
  RETURN jsonb_build_object('allowed',false,'reason','CYCLE_INACTIVE');
 END IF;

 SELECT * INTO v_attempt FROM codezero_private.billing_quota_attempts
  WHERE user_id=p_user_id AND subscription_id=p_subscription_id
    AND period_start=p_period_start AND metric=p_metric
    AND attempt_key=p_attempt_key;
 v_existing := FOUND;
 IF v_existing THEN
  IF v_attempt.amount <> p_amount OR v_attempt.request_hash <> p_request_hash THEN
   RAISE EXCEPTION 'QUOTA_IDEMPOTENCY_CONFLICT';
  END IF;
  RETURN jsonb_build_object('allowed',true,'reason','duplicate',
    'used',v_cycle.used,'limit',v_cycle.plan_limit,
    'remaining',CASE WHEN v_cycle.plan_limit<0 THEN -1 ELSE greatest(0,v_cycle.plan_limit-v_cycle.used) END);
 END IF;

 IF v_cycle.plan_limit >= 0 AND (v_cycle.used>v_cycle.plan_limit OR p_amount>v_cycle.plan_limit-v_cycle.used) THEN
  RETURN jsonb_build_object('allowed',false,'reason','limit_reached',
   'used',v_cycle.used,'limit',v_cycle.plan_limit,'remaining',greatest(0,v_cycle.plan_limit-v_cycle.used));
 END IF;

 INSERT INTO codezero_private.billing_quota_attempts
   (user_id,subscription_id,period_start,metric,attempt_key,request_hash,amount)
 VALUES (p_user_id,p_subscription_id,p_period_start,p_metric,p_attempt_key,p_request_hash,p_amount);

 UPDATE codezero_private.billing_quota_cycles
 SET used=used+p_amount
 WHERE user_id=p_user_id AND subscription_id=p_subscription_id
   AND period_start=p_period_start AND metric=p_metric;
 RETURN jsonb_build_object('allowed',true,'reason','granted',
  'used',v_cycle.used+p_amount,'limit',v_cycle.plan_limit,
  'remaining',CASE WHEN v_cycle.plan_limit<0 THEN -1 ELSE greatest(0,v_cycle.plan_limit-v_cycle.used-p_amount) END);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_paid_cycle_quota(uuid,text,timestamptz,text,text,text,integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consume_paid_cycle_quota(uuid,text,timestamptz,text,text,text,integer)
 TO service_role;
COMMIT;

-- Open gates: CREATE a server-only provisioning RPC that confirms payer ownership,
-- base price, paid invoice, no future dates, original cycle, renewal/reconciliation;
-- handle plan upgrades/downgrades transactionally; no client writes to these tables.
-- Audit that PostgreSQL service-role claims cannot be forged via direct REST endpoints.
-- Test real multi-connection concurrency and background retries on isolated Supabase.
-- Test expired corporate contracts and user authorization on ALL existing practice RPCs.
-- This draft never changes existing usage_monthly in production.
