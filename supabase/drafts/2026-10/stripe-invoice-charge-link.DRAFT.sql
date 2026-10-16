-- QA draft: verified Stripe invoice-payment-intent-charge links; not bank settlement.
CREATE TABLE IF NOT EXISTS public.stripe_invoice_charge_links(
 invoice_payment_id text PRIMARY KEY,invoice_id text NOT NULL,
 payment_intent_id text NOT NULL UNIQUE,charge_id text NOT NULL UNIQUE,
 allocated_cents bigint NOT NULL CHECK(allocated_cents>0),
 verified_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.stripe_invoice_charge_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_invoice_charge_links FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.stripe_invoice_charge_links TO service_role;
CREATE UNIQUE INDEX IF NOT EXISTS stripe_balance_unique_charge_source
 ON public.stripe_balance_finance_movements(source_id) WHERE kind='charge';
CREATE OR REPLACE FUNCTION public.finance_link_stripe_invoice_charge(
 p_invoice_id text,p_invoice_payment_id text,p_intent_id text,p_charge_id text,p_amount bigint)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $link$
DECLARE invoice_paid bigint;charge_amount bigint;allocated bigint;stored text;
BEGIN
 IF p_invoice_id !~ '^in_[A-Za-z0-9]+$' OR p_invoice_payment_id !~ '^inpay_[A-Za-z0-9]+$'
 OR p_intent_id !~ '^pi_[A-Za-z0-9]+$' OR p_charge_id !~ '^ch_[A-Za-z0-9]+$'
 OR p_invoice_id IS NULL OR p_invoice_payment_id IS NULL OR p_intent_id IS NULL
 OR p_charge_id IS NULL OR p_amount IS NULL OR p_amount<=0 THEN
 RAISE EXCEPTION 'INVALID_INVOICE_CHARGE_LINK' USING ERRCODE='22023'; END IF;
 SELECT paid_cents INTO invoice_paid FROM public.stripe_invoice_finance_snapshots
 WHERE invoice_id=p_invoice_id FOR UPDATE;
 SELECT amount_cents INTO charge_amount FROM public.stripe_balance_finance_movements
 WHERE source_id=p_charge_id AND kind='charge';
 IF invoice_paid IS NULL OR charge_amount IS NULL OR p_amount>charge_amount THEN
  RAISE EXCEPTION 'INVOICE_CHARGE_EVIDENCE_MISSING' USING ERRCODE='22023'; END IF;
 SELECT COALESCE(sum(allocated_cents),0) INTO allocated FROM public.stripe_invoice_charge_links
 WHERE invoice_id=p_invoice_id AND invoice_payment_id<>p_invoice_payment_id;
 IF allocated+p_amount>invoice_paid THEN
  RAISE EXCEPTION 'INVOICE_PAYMENT_OVERALLOCATED' USING ERRCODE='22023'; END IF;
 INSERT INTO public.stripe_invoice_charge_links
 (invoice_id,invoice_payment_id,payment_intent_id,charge_id,allocated_cents)
 VALUES(p_invoice_id,p_invoice_payment_id,p_intent_id,p_charge_id,p_amount)
 ON CONFLICT(invoice_payment_id) DO UPDATE SET verified_at=now()
 WHERE public.stripe_invoice_charge_links.invoice_id=EXCLUDED.invoice_id AND
 public.stripe_invoice_charge_links.payment_intent_id=EXCLUDED.payment_intent_id AND
 public.stripe_invoice_charge_links.charge_id=EXCLUDED.charge_id AND
 public.stripe_invoice_charge_links.allocated_cents=EXCLUDED.allocated_cents
 RETURNING invoice_payment_id INTO stored;
 IF stored IS NULL THEN RAISE EXCEPTION 'INVOICE_CHARGE_CONFLICT' USING ERRCODE='23505'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.admin_audit_log
 WHERE action='stripe_invoice_charge_linked' AND target_type='invoice_payment' AND target_id=p_invoice_payment_id)
 THEN INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES(NULL,'stripe_invoice_charge_linked','invoice_payment',p_invoice_payment_id,
 pg_catalog.jsonb_build_object('invoice',p_invoice_id,'charge',p_charge_id,'amount_cents',p_amount));END IF;
 RETURN true;
END $link$;
REVOKE ALL ON FUNCTION public.finance_link_stripe_invoice_charge(text,text,text,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_link_stripe_invoice_charge(text,text,text,text,bigint) TO service_role;
