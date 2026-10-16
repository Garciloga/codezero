-- DRAFT ONLY. Finance reports read one PostgreSQL statement snapshot.
-- Security: callable by service_role only AFTER backend finance.view authorization.
-- Deliberately not part of automatically deployed migration history.
CREATE OR REPLACE FUNCTION public.finance_entries_consistent_snapshot(p_month text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $finance_entries$
DECLARE
 v_start date;
 v_rows jsonb;
BEGIN
 IF p_month IS NULL OR p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
    OR substring(p_month from 1 for 4)::integer < 1 THEN
  RAISE EXCEPTION 'INVALID_FINANCE_PERIOD' USING ERRCODE = '22023';
 END IF;
 v_start := pg_catalog.make_date(
   substring(p_month from 1 for 4)::integer,
   substring(p_month from 6 for 2)::integer,1);
 SELECT COALESCE(jsonb_agg(to_jsonb(e) ORDER BY e.operation_date DESC,e.id DESC),'[]'::jsonb)
 INTO v_rows
 FROM (
  SELECT id,operation_date,kind,description,amount_net,iva_rate,
         iva_creditable,retention_code,iva_amount,withheld_isr,withheld_iva,status
  FROM public.finance_entries
  WHERE operation_date >= v_start
    AND operation_date < (v_start + INTERVAL '1 month')::date
  ORDER BY operation_date DESC,id DESC
  LIMIT 20001
 ) AS e;
 IF jsonb_array_length(v_rows) > 20000 THEN
  RAISE EXCEPTION 'FINANCE_REPORT_LIMIT_EXCEEDED' USING ERRCODE = '54000';
 END IF;
 RETURN v_rows;
END
$finance_entries$;
REVOKE ALL ON FUNCTION public.finance_entries_consistent_snapshot(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_entries_consistent_snapshot(text) TO service_role;

CREATE OR REPLACE FUNCTION public.finance_obligations_consistent_snapshot()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $finance_obligations$
DECLARE v_rows jsonb;
BEGIN
 SELECT COALESCE(jsonb_agg(to_jsonb(o) ORDER BY o.due_date ASC,o.id ASC),'[]'::jsonb)
 INTO v_rows
 FROM (
  SELECT id,direction,counterparty,description,amount_total,amount_paid,due_date,state
  FROM public.finance_obligations
  ORDER BY due_date ASC,id ASC
  LIMIT 20001
 ) AS o;
 IF jsonb_array_length(v_rows) > 20000 THEN
  RAISE EXCEPTION 'FINANCE_REPORT_LIMIT_EXCEEDED' USING ERRCODE = '54000';
 END IF;
 RETURN v_rows;
END
$finance_obligations$;
REVOKE ALL ON FUNCTION public.finance_obligations_consistent_snapshot() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_obligations_consistent_snapshot() TO service_role;
