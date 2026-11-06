-- QA-ONLY PATCH: no production, no real charges or entitlement changes.
-- Migration replaces only an existing QA SECURITY INVOKER reserve function.
-- The immutable table, rows, uniqueness and authorization are unchanged.
-- Fresh Stripe TEST proration may be LESS than the consented maximum.
-- A higher amount remains rejected, always.
BEGIN;
CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_test_execution_reserve(
 p_request uuid,p_org uuid,p_quote uuid,p_revision integer,
 p_operation uuid,p_owner uuid,p_annual_invoice text,p_expected_cents bigint
) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_request public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
 v_decision public.enterprise_modular_qa_seat_change_reviews%ROWTYPE;
 v_reservation public.enterprise_modular_qa_seat_test_execution_reservations%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_quote IS NULL OR p_operation IS NULL
    OR p_owner IS NULL OR p_revision IS NULL OR p_revision<1
    OR p_annual_invoice IS NULL OR p_annual_invoice !~ '^in_[A-Za-z0-9]+$'
    OR p_expected_cents IS NULL OR p_expected_cents<=0 THEN
  RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_INVALID';
 END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.platform_internal_organizations i
   JOIN public.organization_memberships m
     ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
   JOIN public.profiles p ON p.id=i.platform_owner_id
   WHERE i.platform_owner_id=p_owner AND i.enabled AND m.active
     AND m.role='owner' AND p.role='owner' AND p.status='active'
 ) THEN RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_OWNER_REQUIRED'; END IF;
 SELECT * INTO v_request FROM public.enterprise_modular_qa_seat_change_requests
  WHERE request_id=p_request AND organization_id=p_org AND quote_id=p_quote
   AND quote_revision=p_revision FOR SHARE;
 IF NOT FOUND OR v_request.direction<>'increase' OR
    v_request.requested_seats<=v_request.old_seats OR
    v_request.provider_estimate_cents IS NULL OR
    p_expected_cents>v_request.provider_estimate_cents OR
    v_request.current_paid_through<=clock_timestamp() OR
    v_request.stripe_livemode<>false THEN
  RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_REQUEST_NOT_READY';
 END IF;
 SELECT * INTO v_decision FROM public.enterprise_modular_qa_seat_change_reviews
  WHERE request_id=p_request AND organization_id=p_org
   AND review_kind='approve_for_qa_review' FOR SHARE;
 IF NOT FOUND OR v_decision.owner_id<>p_owner OR
    v_decision.reviewed_at<clock_timestamp()-interval '15 days' OR
    v_request.consent_by=p_owner THEN
  RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_OWNER_REVIEW_REQUIRED';
 END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=p_quote AND q.organization_id=p_org
   AND q.current_revision=p_revision AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_QUOTE_STALE'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.stripe_invoice_id=p_annual_invoice
   AND t.organization_id=p_org AND t.quote_id=p_quote
   AND t.quote_revision=p_revision
   AND t.stripe_subscription_id=v_request.stripe_subscription_id
   AND t.stripe_price_id=v_request.stripe_price_id
   AND t.checkout_session_id=v_request.stripe_checkout_session_id
   AND t.seat_count=v_request.old_seats AND t.stripe_livemode=false
   AND t.paid_through>=v_request.current_paid_through
 ) THEN RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_PAID_TERM_REQUIRED'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_request.stripe_subscription_id,0));
 SELECT * INTO v_reservation
  FROM public.enterprise_modular_qa_seat_test_execution_reservations
  WHERE request_id=p_request FOR UPDATE;
 IF FOUND THEN
  IF v_reservation.organization_id=p_org AND v_reservation.quote_id=p_quote
    AND v_reservation.quote_revision=p_revision
    AND v_reservation.operation_key=p_operation
    AND v_reservation.owner_id=p_owner
    AND v_reservation.original_annual_invoice_id=p_annual_invoice
    AND v_reservation.expected_provider_cents=p_expected_cents
  THEN
   RETURN pg_catalog.jsonb_build_object(
    'requestId',p_request,'reserved',true,'replayed',true,
    'mayCallStripe',false,'grantsEntitlements',false);
  END IF;
  RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_IDEMPOTENCY_CONFLICT';
 END IF;
 IF EXISTS(
  SELECT 1 FROM public.enterprise_modular_qa_seat_test_execution_reservations
  WHERE stripe_subscription_id=v_request.stripe_subscription_id
 ) THEN RAISE EXCEPTION 'QA_SEAT_TEST_EXECUTION_SUBSCRIPTION_ALREADY_RESERVED'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_test_execution_reservations(
  request_id,organization_id,quote_id,quote_revision,operation_key,
  owner_id,stripe_subscription_id,original_annual_invoice_id,
  requested_seats,expected_provider_cents
 ) VALUES(
  p_request,p_org,p_quote,p_revision,p_operation,p_owner,
  v_request.stripe_subscription_id,p_annual_invoice,
  v_request.requested_seats,p_expected_cents
 );
 RETURN pg_catalog.jsonb_build_object(
  'requestId',p_request,'reserved',true,'replayed',false,
  'mayCallStripe',true,'grantsEntitlements',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_test_execution_reserve(
 uuid,uuid,uuid,integer,uuid,uuid,text,bigint)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_test_execution_reserve(
 uuid,uuid,uuid,integer,uuid,uuid,text,bigint)
 TO service_role;
COMMIT;
