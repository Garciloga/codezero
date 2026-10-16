-- QA draft, Stripe refund evidence only, no bank settlement claim.
CREATE TABLE IF NOT EXISTS public.stripe_refund_charge_links(
 refund_id text PRIMARY KEY,charge_id text NOT NULL,amount_cents bigint NOT NULL CHECK(amount_cents>0),
 verified_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.stripe_refund_charge_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_refund_charge_links FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.stripe_refund_charge_links TO service_role;
CREATE UNIQUE INDEX IF NOT EXISTS stripe_balance_unique_refund_source
 ON public.stripe_balance_finance_movements(source_id) WHERE kind='refund';
CREATE OR REPLACE FUNCTION public.finance_link_stripe_refund_charge(
 p_refund_id text,p_charge_id text,p_amount bigint)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $refund_link$
DECLARE charge_amount bigint;refund_amount bigint;allocated bigint;stored text;
BEGIN
 IF p_refund_id IS NULL OR p_charge_id IS NULL OR p_amount IS NULL OR
 p_refund_id !~ '^re_[A-Za-z0-9]+$' OR p_charge_id !~ '^ch_[A-Za-z0-9]+$' OR p_amount<=0
 THEN RAISE EXCEPTION 'INVALID_REFUND_LINK' USING ERRCODE='22023'; END IF;
 SELECT amount_cents INTO charge_amount FROM public.stripe_balance_finance_movements
 WHERE source_id=p_charge_id AND kind='charge' FOR UPDATE;
 SELECT amount_cents INTO refund_amount FROM public.stripe_balance_finance_movements
 WHERE source_id=p_refund_id AND kind='refund';
 IF charge_amount IS NULL OR refund_amount IS NULL OR refund_amount<>-p_amount THEN
  RAISE EXCEPTION 'REFUND_CHARGE_BALANCE_MISSING' USING ERRCODE='22023'; END IF;
 SELECT COALESCE(sum(amount_cents),0) INTO allocated FROM public.stripe_refund_charge_links
 WHERE charge_id=p_charge_id AND refund_id<>p_refund_id;
 IF allocated+p_amount>charge_amount THEN
 RAISE EXCEPTION 'REFUNDS_EXCEED_CHARGE' USING ERRCODE='22023'; END IF;
 INSERT INTO public.stripe_refund_charge_links(refund_id,charge_id,amount_cents)
 VALUES(p_refund_id,p_charge_id,p_amount)
 ON CONFLICT(refund_id) DO UPDATE SET verified_at=now()
 WHERE public.stripe_refund_charge_links.charge_id=EXCLUDED.charge_id
 AND public.stripe_refund_charge_links.amount_cents=EXCLUDED.amount_cents
 RETURNING refund_id INTO stored;
 IF stored IS NULL THEN RAISE EXCEPTION 'REFUND_LINK_CONFLICT' USING ERRCODE='23505'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.admin_audit_log
 WHERE action='stripe_refund_charge_linked' AND target_type='stripe_refund' AND target_id=p_refund_id)
 THEN INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
 VALUES(NULL,'stripe_refund_charge_linked','stripe_refund',p_refund_id,
 pg_catalog.jsonb_build_object('charge',p_charge_id,'amount_cents',p_amount));END IF;
 RETURN true;
END $refund_link$;
REVOKE ALL ON FUNCTION public.finance_link_stripe_refund_charge(text,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_link_stripe_refund_charge(text,text,bigint) TO service_role;
