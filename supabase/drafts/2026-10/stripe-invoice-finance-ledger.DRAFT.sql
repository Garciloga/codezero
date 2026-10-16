-- QA first. Stripe invoice amounts are reconciled, NOT CFDI nor Stripe payout fees.
CREATE TABLE IF NOT EXISTS public.stripe_invoice_finance_snapshots(
 invoice_id text PRIMARY KEY,customer_id text NOT NULL,currency text NOT NULL DEFAULT 'mxn'
 CHECK(currency='mxn'),
 base_cents bigint NOT NULL CHECK(base_cents>=0),
 tax_cents bigint NOT NULL CHECK(tax_cents>=0),
 total_cents bigint NOT NULL CHECK(total_cents>=0),
 paid_cents bigint NOT NULL CHECK(paid_cents>=0),
 needs_tax_review boolean NOT NULL DEFAULT false,
 needs_payment_review boolean NOT NULL DEFAULT true,
 reconciliation_status text NOT NULL DEFAULT 'pending'
 CHECK(reconciliation_status IN ('pending','verified')),
 recorded_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT stripe_finance_invoice_sum CHECK(base_cents+tax_cents=total_cents),
 CONSTRAINT stripe_finance_invoice_paid CHECK(paid_cents<=total_cents)
);
-- Existing QA foundations are create-if-not-exists; add columns without losing records.
ALTER TABLE public.stripe_invoice_finance_snapshots
 ADD COLUMN IF NOT EXISTS needs_payment_review boolean NOT NULL DEFAULT true;
ALTER TABLE public.stripe_invoice_finance_snapshots
 ADD COLUMN IF NOT EXISTS reconciliation_status text NOT NULL DEFAULT 'pending'
 CHECK(reconciliation_status IN ('pending','verified'));
ALTER TABLE public.stripe_invoice_finance_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_invoice_finance_snapshots FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.stripe_invoice_finance_snapshots TO service_role;

DROP FUNCTION IF EXISTS public.finance_record_stripe_invoice(text,text,bigint,bigint,bigint,bigint);
CREATE OR REPLACE FUNCTION public.finance_record_stripe_invoice(
 p_invoice_id text,p_customer_id text,p_total_cents bigint,p_base_cents bigint,
 p_tax_cents bigint,p_paid_cents bigint,p_payment_review boolean)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $stripe_invoice$
DECLARE saved_id text;
BEGIN
 IF p_invoice_id IS NULL OR p_invoice_id !~ '^in_[A-Za-z0-9]+$'
 OR p_customer_id IS NULL OR p_customer_id !~ '^cus_[A-Za-z0-9]+$'
 OR p_total_cents IS NULL OR p_base_cents IS NULL OR p_tax_cents IS NULL OR p_paid_cents IS NULL
 OR p_payment_review IS NULL
 OR p_total_cents<0 OR p_base_cents<0 OR p_tax_cents<0 OR p_paid_cents<0
 OR p_base_cents+p_tax_cents<>p_total_cents OR p_paid_cents>p_total_cents
 OR p_total_cents>99999999999 THEN
   RAISE EXCEPTION 'INVALID_STRIPE_FINANCIAL_VALUES' USING ERRCODE='22023';
 END IF;
 -- Serialize replays and ensure exactly one financial audit.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_invoice_id,13));
 INSERT INTO public.stripe_invoice_finance_snapshots
 (invoice_id,customer_id,base_cents,tax_cents,total_cents,paid_cents,needs_tax_review,needs_payment_review)
 VALUES(p_invoice_id,p_customer_id,p_base_cents,p_tax_cents,p_total_cents,p_paid_cents,
 p_total_cents>0 AND p_tax_cents=0,p_payment_review)
 ON CONFLICT(invoice_id) DO UPDATE
 SET paid_cents=GREATEST(public.stripe_invoice_finance_snapshots.paid_cents,EXCLUDED.paid_cents),
     needs_payment_review=public.stripe_invoice_finance_snapshots.needs_payment_review OR EXCLUDED.needs_payment_review,
     updated_at=now()
 WHERE public.stripe_invoice_finance_snapshots.customer_id=EXCLUDED.customer_id AND
 public.stripe_invoice_finance_snapshots.base_cents=EXCLUDED.base_cents AND
 public.stripe_invoice_finance_snapshots.tax_cents=EXCLUDED.tax_cents AND
 public.stripe_invoice_finance_snapshots.total_cents=EXCLUDED.total_cents
 RETURNING invoice_id INTO saved_id;
 IF saved_id IS NULL THEN
  RAISE EXCEPTION 'STRIPE_INVOICE_CONFLICT' USING ERRCODE='23505';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.admin_audit_log
 WHERE action='stripe_invoice_finance_recorded' AND target_type='stripe_invoice'
 AND target_id=p_invoice_id) THEN
  INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
  VALUES(NULL,'stripe_invoice_finance_recorded','stripe_invoice',p_invoice_id,
   pg_catalog.jsonb_build_object('total_cents',p_total_cents,
   'base_cents',p_base_cents,'tax_cents',p_tax_cents,'paid_cents',p_paid_cents));
 END IF;
 RETURN true;
END
$stripe_invoice$;
REVOKE ALL ON FUNCTION public.finance_record_stripe_invoice(text,text,bigint,bigint,bigint,bigint,boolean)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_record_stripe_invoice(text,text,bigint,bigint,bigint,bigint,boolean)
 TO service_role;
