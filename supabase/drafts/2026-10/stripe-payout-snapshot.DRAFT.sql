CREATE OR REPLACE FUNCTION public.finance_stripe_payout_snapshot()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $report$
DECLARE result jsonb;
BEGIN
 SELECT COALESCE(jsonb_agg(to_jsonb(e) ORDER BY e.payout_id),'[]'::jsonb) INTO result
 FROM (SELECT p.payout_id,p.amount_cents,p.stripe_status,p.bank_confirmed,
 (SELECT count(*)::int FROM public.stripe_payout_members m WHERE m.payout_id=p.payout_id) member_count
 FROM public.stripe_payout_evidence p ORDER BY p.payout_id LIMIT 20001)e;
 IF jsonb_array_length(result)>20000 THEN
  RAISE EXCEPTION 'PAYOUT_REPORT_LIMIT' USING ERRCODE='54000'; END IF;
 RETURN result;
END $report$;
REVOKE ALL ON FUNCTION public.finance_stripe_payout_snapshot() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_stripe_payout_snapshot() TO service_role;
