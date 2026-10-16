-- QA draft. 'paid' is Stripe's payout status, NOT bank confirmation.
CREATE TABLE IF NOT EXISTS public.stripe_payout_evidence(
 payout_id text PRIMARY KEY,amount_cents bigint NOT NULL CHECK(amount_cents>0),
 currency text NOT NULL DEFAULT 'mxn' CHECK(currency='mxn'),
 stripe_status text NOT NULL CHECK(stripe_status IN ('pending','in_transit','paid')),
 stripe_matched boolean NOT NULL DEFAULT true CHECK(stripe_matched),
 bank_confirmed boolean NOT NULL DEFAULT false CHECK(NOT bank_confirmed),
 recorded_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.stripe_payout_members(
 payout_id text NOT NULL REFERENCES public.stripe_payout_evidence(payout_id),
 transaction_id text NOT NULL UNIQUE REFERENCES public.stripe_balance_finance_movements(transaction_id),
 PRIMARY KEY(payout_id,transaction_id)
);
ALTER TABLE public.stripe_payout_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_payout_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_payout_evidence,public.stripe_payout_members FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.stripe_payout_evidence TO service_role;
GRANT SELECT,INSERT ON public.stripe_payout_members TO service_role;

CREATE OR REPLACE FUNCTION public.finance_record_stripe_payout(
 p_payout_id text,p_amount bigint,p_status text,p_transactions jsonb)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $payout$
DECLARE member text;member_net bigint;member_status text;gross bigint:=0;
 cnt int:=0;seen text[]:=ARRAY[]::text[];prior_count int;prior_status text;stored text;
BEGIN
 IF p_payout_id IS NULL OR p_payout_id !~ '^po_[A-Za-z0-9]+$'
 OR p_amount IS NULL OR p_amount<=0 OR p_amount>99999999999
 OR p_status IS NULL OR p_status NOT IN ('pending','in_transit','paid')
 OR p_transactions IS NULL OR jsonb_typeof(p_transactions)<>'array'
 OR jsonb_array_length(p_transactions)<1 OR jsonb_array_length(p_transactions)>20000
 THEN RAISE EXCEPTION 'INVALID_STRIPE_PAYOUT' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_payout_id,35));
 FOR member IN SELECT jsonb_array_elements_text(p_transactions) LOOP
  IF member !~ '^txn_[A-Za-z0-9]+$' OR member=ANY(seen) THEN
    RAISE EXCEPTION 'PAYOUT_MEMBER_INVALID' USING ERRCODE='22023'; END IF;
  seen:=array_append(seen,member);cnt:=cnt+1;
  SELECT net_cents,status INTO member_net,member_status
  FROM public.stripe_balance_finance_movements WHERE transaction_id=member FOR UPDATE;
  IF member_net IS NULL OR member_status<>'available' THEN
    RAISE EXCEPTION 'PAYOUT_MOVEMENT_UNAVAILABLE' USING ERRCODE='22023'; END IF;
  gross:=gross+member_net;
 END LOOP;
 IF gross<>p_amount THEN RAISE EXCEPTION 'PAYOUT_TOTAL_MISMATCH' USING ERRCODE='22023'; END IF;
 SELECT stripe_status INTO prior_status FROM public.stripe_payout_evidence WHERE payout_id=p_payout_id FOR UPDATE;
 IF prior_status='paid' AND p_status<>'paid' THEN RAISE EXCEPTION 'PAYOUT_STATE_REGRESSION' USING ERRCODE='22023'; END IF;
 INSERT INTO public.stripe_payout_evidence(payout_id,amount_cents,stripe_status)
 VALUES(p_payout_id,p_amount,p_status)
 ON CONFLICT(payout_id) DO UPDATE SET stripe_status=EXCLUDED.stripe_status,updated_at=now()
 WHERE public.stripe_payout_evidence.amount_cents=EXCLUDED.amount_cents
 RETURNING payout_id INTO stored;
 IF stored IS NULL THEN RAISE EXCEPTION 'PAYOUT_REPLAY_CONFLICT' USING ERRCODE='23505'; END IF;
 SELECT count(*) INTO prior_count FROM public.stripe_payout_members WHERE payout_id=p_payout_id;
 IF prior_count>0 AND (prior_count<>cnt OR EXISTS(
  SELECT 1 FROM public.stripe_payout_members WHERE payout_id=p_payout_id
  AND transaction_id<>ALL(seen))) THEN
   RAISE EXCEPTION 'PAYOUT_MEMBERS_CHANGED' USING ERRCODE='23505'; END IF;
 FOR member IN SELECT unnest(seen) LOOP
  INSERT INTO public.stripe_payout_members(payout_id,transaction_id) VALUES(p_payout_id,member)
  ON CONFLICT(payout_id,transaction_id) DO NOTHING;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM public.admin_audit_log WHERE action='stripe_payout_recorded'
  AND target_type='stripe_payout' AND target_id=p_payout_id) THEN
  INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
  VALUES(NULL,'stripe_payout_recorded','stripe_payout',p_payout_id,
   pg_catalog.jsonb_build_object('amount_cents',p_amount,'members',cnt,'bank_confirmed',false));
 END IF;
 RETURN true;
END $payout$;
REVOKE ALL ON FUNCTION public.finance_record_stripe_payout(text,bigint,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_record_stripe_payout(text,bigint,text,jsonb) TO service_role;
