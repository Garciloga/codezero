CREATE TABLE IF NOT EXISTS public.stripe_balance_finance_movements(
transaction_id text PRIMARY KEY,source_id text NOT NULL,
kind text NOT NULL CHECK(kind IN ('charge','refund')),currency text NOT NULL DEFAULT 'mxn' CHECK(currency='mxn'),
amount_cents bigint NOT NULL,fee_cents bigint NOT NULL CHECK(fee_cents>=0),net_cents bigint NOT NULL,
status text NOT NULL CHECK(status IN ('pending','available')),
recorded_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
CONSTRAINT stripe_balance_math CHECK(net_cents=amount_cents-fee_cents),
CONSTRAINT stripe_balance_direction CHECK((kind='charge' AND amount_cents>0) OR (kind='refund' AND amount_cents<0))
);
ALTER TABLE public.stripe_balance_finance_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_balance_finance_movements FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.stripe_balance_finance_movements TO service_role;
CREATE OR REPLACE FUNCTION public.finance_record_stripe_balance(p_transaction_id text,p_source_id text,p_kind text,p_amount_cents bigint,p_fee_cents bigint,p_net_cents bigint,p_status text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $ledger$
DECLARE stored text;
BEGIN
 IF p_transaction_id !~ '^txn_[A-Za-z0-9]+$' OR
 NOT((p_kind='charge' AND p_source_id ~ '^ch_[A-Za-z0-9]+$') OR (p_kind='refund' AND p_source_id ~ '^re_[A-Za-z0-9]+$'))
 OR p_status NOT IN ('pending','available') OR p_transaction_id IS NULL OR p_source_id IS NULL OR p_status IS NULL
 OR p_amount_cents IS NULL OR p_fee_cents IS NULL OR p_net_cents IS NULL OR p_fee_cents<0
 OR p_amount_cents-p_fee_cents<>p_net_cents OR abs(p_amount_cents)>99999999999
 OR p_fee_cents>99999999999 OR (p_kind='charge' AND p_amount_cents<=0)
 OR (p_kind='refund' AND p_amount_cents>=0)
 THEN RAISE EXCEPTION 'INVALID_BALANCE_EVIDENCE' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_transaction_id,21));
 INSERT INTO public.stripe_balance_finance_movements(transaction_id,source_id,kind,amount_cents,fee_cents,net_cents,status)
 VALUES(p_transaction_id,p_source_id,p_kind,p_amount_cents,p_fee_cents,p_net_cents,p_status)
 ON CONFLICT(transaction_id) DO UPDATE SET
 status=CASE WHEN public.stripe_balance_finance_movements.status='available' THEN 'available' ELSE EXCLUDED.status END,updated_at=now()
 WHERE public.stripe_balance_finance_movements.source_id=EXCLUDED.source_id AND public.stripe_balance_finance_movements.kind=EXCLUDED.kind
 AND public.stripe_balance_finance_movements.amount_cents=EXCLUDED.amount_cents AND public.stripe_balance_finance_movements.fee_cents=EXCLUDED.fee_cents
 AND public.stripe_balance_finance_movements.net_cents=EXCLUDED.net_cents RETURNING transaction_id INTO stored;
 IF stored IS NULL THEN RAISE EXCEPTION 'BALANCE_REPLAY_CONFLICT' USING ERRCODE='23505'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.admin_audit_log WHERE action='stripe_balance_finance_recorded' AND target_type='stripe_balance' AND target_id=p_transaction_id)
 THEN INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) VALUES
 (NULL,'stripe_balance_finance_recorded','stripe_balance',p_transaction_id,pg_catalog.jsonb_build_object('amount_cents',p_amount_cents,'fee_cents',p_fee_cents,'net_cents',p_net_cents,'kind',p_kind)); END IF;
 RETURN true;
END $ledger$;
REVOKE ALL ON FUNCTION public.finance_record_stripe_balance(text,text,text,bigint,bigint,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_record_stripe_balance(text,text,text,bigint,bigint,bigint,text) TO service_role;
