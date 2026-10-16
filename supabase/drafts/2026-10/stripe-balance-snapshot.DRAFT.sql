CREATE OR REPLACE FUNCTION public.finance_stripe_balance_snapshot()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $q$
SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.transaction_id),'[]'::jsonb)
FROM (SELECT transaction_id,source_id,kind,amount_cents,fee_cents,net_cents,status
FROM public.stripe_balance_finance_movements ORDER BY transaction_id LIMIT 20001)x
$q$;
REVOKE ALL ON FUNCTION public.finance_stripe_balance_snapshot() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_stripe_balance_snapshot() TO service_role;
