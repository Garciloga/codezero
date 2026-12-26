-- QA-only additive functions for the separate v2 consent + owner workflow.
-- Both use SECURITY INVOKER, only service_role EXECUTE, no Stripe writes.
-- The provider UPDATE path is NOT implemented; all JSON replies deny billing.
BEGIN;

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_v2_submit(
 p_request uuid,p_org uuid,p_quote uuid,p_revision integer,
 p_sequence integer,p_operation uuid,p_manager uuid,
 p_session text,p_subscription text,p_price text,
 p_annual_invoice text,p_predecessor_invoice text,
 p_old_seats integer,p_new_seats integer,p_paid_through timestamptz,
 p_approved_maximum bigint
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_old public.enterprise_modular_qa_seat_v2_requests%ROWTYPE;
 v_previous_seats integer;
 v_previous_invoice text;
 v_previous_paid_at timestamptz;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_quote IS NULL OR
    p_revision IS NULL OR p_revision<1 OR p_sequence IS NULL OR
    p_sequence NOT BETWEEN 2 AND 100 OR
    p_operation IS NULL OR p_manager IS NULL OR
    p_session IS NULL OR p_session !~ '^cs_test_[A-Za-z0-9]+$' OR
    p_subscription IS NULL OR p_subscription !~ '^sub_[A-Za-z0-9]+$' OR
    p_price IS NULL OR p_price !~ '^price_[A-Za-z0-9]+$' OR
    p_annual_invoice IS NULL OR p_annual_invoice !~ '^in_[A-Za-z0-9]+$' OR
    p_predecessor_invoice IS NULL OR p_predecessor_invoice !~ '^in_[A-Za-z0-9]+$' OR
    p_annual_invoice=p_predecessor_invoice OR
    p_old_seats IS NULL OR p_old_seats NOT BETWEEN 6 AND 100000 OR
    p_new_seats IS NULL OR p_new_seats<=p_old_seats OR p_new_seats>100000 OR
    p_paid_through IS NULL OR p_paid_through<=clock_timestamp() OR
    p_approved_maximum IS NULL OR p_approved_maximum<=0
 THEN RAISE EXCEPTION 'QA_SEAT_V2_SUBMIT_INVALID'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.organization_memberships m
  WHERE m.organization_id=p_org AND m.user_id=p_manager
    AND m.active AND m.role IN ('owner','admin')
 ) OR EXISTS(
  SELECT 1 FROM public.platform_internal_organizations i
  WHERE i.organization_id=p_org AND i.enabled
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_MANAGER_DENIED'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=p_quote AND q.organization_id=p_org
   AND q.current_revision=p_revision AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_QUOTE_STALE'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(p_subscription,0));
 SELECT * INTO v_old FROM public.enterprise_modular_qa_seat_v2_requests
 WHERE organization_id=p_org AND operation_key=p_operation FOR SHARE;
 IF FOUND THEN
  IF v_old.request_id=p_request AND v_old.quote_id=p_quote
    AND v_old.quote_revision=p_revision AND v_old.sequence_no=p_sequence
    AND v_old.consent_by=p_manager
    AND v_old.stripe_checkout_session_id=p_session
    AND v_old.stripe_subscription_id=p_subscription
    AND v_old.stripe_price_id=p_price
    AND v_old.base_annual_invoice_id=p_annual_invoice
    AND v_old.predecessor_invoice_id=p_predecessor_invoice
    AND v_old.old_seats=p_old_seats AND v_old.requested_seats=p_new_seats
    AND v_old.paid_through=p_paid_through
    AND v_old.approved_maximum_cents=p_approved_maximum
  THEN RETURN pg_catalog.jsonb_build_object(
   'requestId',p_request,'sequence',p_sequence,
   'submitted',true,'replayed',true,'mayCallStripe',false,
   'grantsEntitlements',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_V2_SUBMIT_IDEMPOTENCY_CONFLICT';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.stripe_invoice_id=p_annual_invoice
   AND t.organization_id=p_org AND t.quote_id=p_quote
   AND t.quote_revision=p_revision
   AND t.stripe_subscription_id=p_subscription
   AND t.stripe_price_id=p_price
   AND t.checkout_session_id=p_session
   AND t.seat_count<p_old_seats
   AND t.paid_through=p_paid_through
   AND t.stripe_livemode=false
   AND t.evidence_kind IN ('paid_test','renewal_paid_test')
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_SIGNED_ANNUAL_REQUIRED'; END IF;
 IF p_sequence=2 THEN
  SELECT a.requested_seats,a.stripe_invoice_id,a.invoice_paid_at
  INTO v_previous_seats,v_previous_invoice,v_previous_paid_at
  FROM public.enterprise_modular_qa_seat_amendment_invoices a
    JOIN public.enterprise_modular_qa_seat_change_requests r
      ON r.request_id=a.request_id AND r.organization_id=a.organization_id
  WHERE a.stripe_invoice_id=p_predecessor_invoice
    AND a.organization_id=p_org AND a.quote_id=p_quote
    AND a.quote_revision=p_revision
    AND a.stripe_subscription_id=p_subscription
    AND a.annual_invoice_id=p_annual_invoice
    AND a.paid_through=p_paid_through
    AND r.stripe_price_id=p_price AND r.stripe_checkout_session_id=p_session
    AND a.stripe_livemode=false
  FOR SHARE OF a,r;
 ELSE
  SELECT r.requested_seats,r.stripe_invoice_id,r.invoice_paid_at
  INTO v_previous_seats,v_previous_invoice,v_previous_paid_at
  FROM public.enterprise_modular_qa_seat_v2_receipts r
  WHERE r.stripe_invoice_id=p_predecessor_invoice
   AND r.stripe_subscription_id=p_subscription
   AND r.sequence_no=p_sequence-1
   AND r.organization_id=p_org AND r.quote_id=p_quote
   AND r.quote_revision=p_revision
   AND r.stripe_price_id=p_price
   AND r.base_annual_invoice_id=p_annual_invoice
   AND r.paid_through=p_paid_through AND r.stripe_livemode=false
  FOR SHARE;
 END IF;
 IF v_previous_invoice IS NULL OR
    v_previous_invoice<>p_predecessor_invoice OR
    v_previous_seats<>p_old_seats OR
    v_previous_paid_at>clock_timestamp()
 THEN RAISE EXCEPTION 'QA_SEAT_V2_PREDECESSOR_NOT_SIGNED'; END IF;
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_v2_requests r
    LEFT JOIN public.enterprise_modular_qa_seat_v2_reviews d
      ON d.request_id=r.request_id
  WHERE r.stripe_subscription_id=p_subscription
   AND r.sequence_no>=p_sequence
   AND (d.request_id IS NULL OR d.review_kind<>'reject')
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_COMPETING_REQUEST'; END IF;
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_v2_reservations x
  WHERE x.stripe_subscription_id=p_subscription
   AND NOT EXISTS(
    SELECT 1 FROM public.enterprise_modular_qa_seat_v2_receipts receipt
    WHERE receipt.request_id=x.request_id
     AND receipt.stripe_subscription_id=x.stripe_subscription_id
     AND receipt.sequence_no=x.sequence_no
   )
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_PENDING_RESERVATION'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_v2_requests(
  request_id,organization_id,quote_id,quote_revision,sequence_no,
  operation_key,consent_by,stripe_checkout_session_id,
  stripe_subscription_id,stripe_price_id,base_annual_invoice_id,
  predecessor_invoice_id,old_seats,requested_seats,
  paid_through,approved_maximum_cents)
 VALUES(p_request,p_org,p_quote,p_revision,p_sequence,
  p_operation,p_manager,p_session,p_subscription,p_price,p_annual_invoice,
  p_predecessor_invoice,p_old_seats,p_new_seats,p_paid_through,
  p_approved_maximum);
 RETURN pg_catalog.jsonb_build_object(
  'requestId',p_request,'sequence',p_sequence,
  'submitted',true,'replayed',false,'mayCallStripe',false,
  'grantsEntitlements',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_v2_submit(
 uuid,uuid,uuid,integer,integer,uuid,uuid,text,text,text,text,text,
 integer,integer,timestamptz,bigint)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_v2_submit(
 uuid,uuid,uuid,integer,integer,uuid,uuid,text,text,text,text,text,
 integer,integer,timestamptz,bigint)
 TO service_role;

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_v2_decide(
 p_request uuid,p_org uuid,p_operation uuid,p_owner uuid,
 p_decision text,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_req public.enterprise_modular_qa_seat_v2_requests%ROWTYPE;
 v_old public.enterprise_modular_qa_seat_v2_reviews%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_operation IS NULL OR
    p_owner IS NULL OR p_decision IS NULL OR
    p_decision NOT IN ('approve_for_qa_review','reject') OR
    (p_decision='approve_for_qa_review' AND p_reason IS NOT NULL) OR
    (p_decision='reject' AND
       (p_reason IS NULL OR char_length(p_reason) NOT BETWEEN 10 AND 500))
 THEN RAISE EXCEPTION 'QA_SEAT_V2_DECISION_INVALID'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.platform_internal_organizations i
   JOIN public.organization_memberships m
     ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
   JOIN public.profiles p ON p.id=i.platform_owner_id
  WHERE i.platform_owner_id=p_owner AND i.enabled AND m.active
   AND m.role='owner' AND p.role='owner' AND p.status='active'
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_OWNER_DENIED'; END IF;
 SELECT * INTO v_req FROM public.enterprise_modular_qa_seat_v2_requests
 WHERE request_id=p_request AND organization_id=p_org FOR SHARE;
 IF NOT FOUND OR v_req.consent_by=p_owner OR
    v_req.stripe_livemode<>false OR v_req.paid_through<=clock_timestamp() OR
    v_req.submitted_at<clock_timestamp()-interval '15 days'
 THEN RAISE EXCEPTION 'QA_SEAT_V2_REVIEW_REQUEST_UNAVAILABLE'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_req.stripe_subscription_id,0));
 IF NOT EXISTS(
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=v_req.quote_id AND q.organization_id=p_org
   AND q.current_revision=v_req.quote_revision
   AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_REVIEW_QUOTE_STALE'; END IF;
 SELECT * INTO v_old FROM public.enterprise_modular_qa_seat_v2_reviews
 WHERE request_id=p_request FOR SHARE;
 IF FOUND THEN
  IF v_old.organization_id=p_org AND v_old.operation_key=p_operation
   AND v_old.owner_id=p_owner AND v_old.review_kind=p_decision
   AND v_old.rejection_reason IS NOT DISTINCT FROM p_reason
  THEN RETURN pg_catalog.jsonb_build_object(
   'requestId',p_request,'review',p_decision,
   'replayed',true,'mayCallStripe',false,
   'grantsEntitlements',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_V2_REVIEW_CONFLICT';
 END IF;
 INSERT INTO public.enterprise_modular_qa_seat_v2_reviews(
  request_id,organization_id,owner_id,operation_key,review_kind,
  rejection_reason)
 VALUES(p_request,p_org,p_owner,p_operation,p_decision,p_reason);
 RETURN pg_catalog.jsonb_build_object(
  'requestId',p_request,'review',p_decision,
  'replayed',false,'mayCallStripe',false,
  'grantsEntitlements',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_v2_decide(
 uuid,uuid,uuid,uuid,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_v2_decide(
 uuid,uuid,uuid,uuid,text,text) TO service_role;

-- These grants are backend-only. Never expose service_role credentials to
-- clients; the backend must validate tenant+identity+CSRF before invoking.
GRANT INSERT ON public.enterprise_modular_qa_seat_v2_requests TO service_role;
GRANT INSERT ON public.enterprise_modular_qa_seat_v2_reviews TO service_role;
COMMIT;

-- Still NO INSERT on signed receipts; no provider mutation permission.
-- Actual manager and owner API routes remain intentionally disabled.
