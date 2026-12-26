-- Enterprise Modular — v2 sequential seat increase: execution reservation
-- and signed receipt writer. QA ONLY (garciloga-qa). NEVER production.
--
-- Additive: no table is altered or dropped; v1 tables, UNIQUE(subscription)
-- one-shot invariant and every existing grant stay unchanged. Receipts
-- stay non-insertable by service_role directly; the only writer is the
-- SECURITY DEFINER function below, which re-validates the reservation and
-- the signed predecessor inside the same transaction.
--
-- Rollback (QA): DROP FUNCTION public.enterprise_qa_seat_v2_record_receipt(
--  text,text,uuid,uuid,timestamptz,timestamptz,timestamptz,bigint,bigint);
-- DROP FUNCTION public.enterprise_qa_seat_v2_reserve_execution(
--  uuid,uuid,uuid,integer,uuid,uuid,text,bigint);
-- (No data is deleted: append-only triggers forbid it by design.)
BEGIN;

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_v2_reserve_execution(
 p_request uuid,p_org uuid,p_quote uuid,p_revision integer,
 p_operation uuid,p_owner uuid,p_predecessor_invoice text,p_expected_cents bigint
) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v jsonb;
BEGIN
 -- All validation (owner, consent, fresh approval, quote current, annual
 -- term, signed predecessor, unsettled/competing reservations, advisory
 -- locks) lives in the already-reviewed reserve_review function.
 v:=public.enterprise_qa_seat_v2_reserve_review(p_request,p_org,p_quote,
  p_revision,p_operation,p_owner,p_predecessor_invoice,p_expected_cents);
 IF (v->>'reserved')::boolean IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'QA_SEAT_V2_RESERVATION_FAILED'; END IF;
 -- A replay means a previous provider call may have happened with an
 -- unknown result: the caller must NOT call Stripe again.
 RETURN v||pg_catalog.jsonb_build_object(
  'mayCallStripe',NOT (v->>'replayed')::boolean,'grantsEntitlements',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_v2_reserve_execution(
 uuid,uuid,uuid,integer,uuid,uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_v2_reserve_execution(
 uuid,uuid,uuid,integer,uuid,uuid,text,bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_v2_record_receipt(
 p_event text,p_invoice text,p_request uuid,p_org uuid,
 p_paid_through timestamptz,p_paid_at timestamptz,p_event_at timestamptz,
 p_due bigint,p_paid bigint
) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 r public.enterprise_modular_qa_seat_v2_reservations%ROWTYPE;
 q public.enterprise_modular_qa_seat_v2_requests%ROWTYPE;
 old public.enterprise_modular_qa_seat_v2_receipts%ROWTYPE;
 prev_invoice text; prev_seats integer; prev_paid timestamptz;
BEGIN
 IF p_event IS NULL OR p_event!~'^evt_[A-Za-z0-9]+$' OR
    p_invoice IS NULL OR p_invoice!~'^in_[A-Za-z0-9]+$' OR
    p_request IS NULL OR p_org IS NULL OR p_paid_through IS NULL OR
    p_paid_at IS NULL OR p_event_at IS NULL OR p_due IS NULL OR
    p_paid IS NULL OR p_due<=0 OR p_paid<>p_due OR p_paid_at>p_event_at
 THEN RAISE EXCEPTION 'QA_SEAT_V2_RECEIPT_INPUT_INVALID'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('qa-seat-v2:'||p_request::text,0));
 SELECT * INTO r FROM public.enterprise_modular_qa_seat_v2_reservations
  WHERE request_id=p_request AND organization_id=p_org FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QA_SEAT_V2_RECEIPT_RESERVATION_MISSING'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(r.stripe_subscription_id,0));
 -- Idempotent replay: same event/invoice/request → duplicate, else conflict.
 SELECT * INTO old FROM public.enterprise_modular_qa_seat_v2_receipts
  WHERE request_id=p_request OR stripe_event_id=p_event OR stripe_invoice_id=p_invoice
  LIMIT 1;
 IF FOUND THEN
  IF old.request_id=p_request AND old.stripe_event_id=p_event AND
     old.stripe_invoice_id=p_invoice AND old.amount_paid_cents=p_paid
  THEN RETURN pg_catalog.jsonb_build_object('recorded',false,'duplicate',true,
   'requestId',p_request,'sequence',old.sequence_no,'grantsEntitlements',false);
  END IF;
  RAISE EXCEPTION 'QA_SEAT_V2_RECEIPT_DUPLICATE_CONFLICT';
 END IF;
 SELECT * INTO q FROM public.enterprise_modular_qa_seat_v2_requests
  WHERE request_id=p_request AND organization_id=p_org;
 IF NOT FOUND OR q.paid_through<>p_paid_through OR
    r.expected_provider_cents<p_paid OR p_paid_at<r.reserved_at-interval '3 seconds' OR
    p_paid_at>=q.paid_through OR p_invoice IN (r.predecessor_invoice_id,r.base_annual_invoice_id)
 THEN RAISE EXCEPTION 'QA_SEAT_V2_RECEIPT_SCOPE_INVALID'; END IF;
 IF EXISTS(SELECT 1 FROM public.enterprise_modular_qa_seat_v2_reviews d
  WHERE d.request_id=p_request AND d.review_kind='reject')
 THEN RAISE EXCEPTION 'QA_SEAT_V2_RECEIPT_REQUEST_REJECTED'; END IF;
 IF r.sequence_no=2 THEN
  SELECT a.stripe_invoice_id,a.requested_seats,a.invoice_paid_at
   INTO prev_invoice,prev_seats,prev_paid
  FROM public.enterprise_modular_qa_seat_amendment_invoices a
  WHERE a.stripe_invoice_id=r.predecessor_invoice_id
   AND a.organization_id=p_org AND a.stripe_subscription_id=r.stripe_subscription_id
   AND a.stripe_livemode=false;
 ELSE
  SELECT x.stripe_invoice_id,x.requested_seats,x.invoice_paid_at
   INTO prev_invoice,prev_seats,prev_paid
  FROM public.enterprise_modular_qa_seat_v2_receipts x
  WHERE x.stripe_subscription_id=r.stripe_subscription_id
   AND x.sequence_no=r.sequence_no-1 AND x.organization_id=p_org
   AND x.stripe_invoice_id=r.predecessor_invoice_id;
 END IF;
 -- Out of order: predecessor not yet signed → caller defers (HTTP 503).
 IF prev_invoice IS NULL THEN
  RAISE EXCEPTION 'QA_SEAT_V2_RECEIPT_PREDECESSOR_PENDING'; END IF;
 IF prev_seats<>r.old_seats OR prev_paid>=p_paid_at THEN
  RAISE EXCEPTION 'QA_SEAT_V2_RECEIPT_PREDECESSOR_MISMATCH'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_v2_receipts(
  stripe_event_id,stripe_invoice_id,request_id,organization_id,quote_id,
  quote_revision,sequence_no,stripe_subscription_id,stripe_price_id,
  base_annual_invoice_id,predecessor_invoice_id,old_seats,requested_seats,
  paid_through,invoice_paid_at,event_created_at,amount_due_cents,amount_paid_cents)
 VALUES(p_event,p_invoice,p_request,p_org,r.quote_id,r.quote_revision,
  r.sequence_no,r.stripe_subscription_id,r.stripe_price_id,
  r.base_annual_invoice_id,r.predecessor_invoice_id,r.old_seats,
  r.requested_seats,p_paid_through,p_paid_at,p_event_at,p_due,p_paid);
 RETURN pg_catalog.jsonb_build_object('recorded',true,'duplicate',false,
  'requestId',p_request,'sequence',r.sequence_no,'grantsEntitlements',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_v2_record_receipt(
 text,text,uuid,uuid,timestamptz,timestamptz,timestamptz,bigint,bigint)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_v2_record_receipt(
 text,text,uuid,uuid,timestamptz,timestamptz,timestamptz,bigint,bigint)
 TO service_role;
COMMIT;
