-- REVIEW ONLY / QA ONLY / NOT A PRODUCTION MIGRATION.
-- Requires verified tenant-scoped enterprise quote, signed Stripe TEST
-- paid-term evidence and controlled service_role RPC. Do not apply to Live.
-- The two tables form an append-only commercial REVIEW ledger: no charges,
-- no grants, no Stripe updates, no contract or subscription writes.
BEGIN;

CREATE TABLE IF NOT EXISTS public.enterprise_modular_qa_seat_change_requests (
 request_id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>=1),
 operation_key uuid NOT NULL,
 stripe_checkout_session_id text NOT NULL CHECK(stripe_checkout_session_id~'^cs_test_[A-Za-z0-9]+$'),
 stripe_subscription_id text NOT NULL CHECK(stripe_subscription_id~'^sub_[A-Za-z0-9]+$'),
 stripe_price_id text NOT NULL CHECK(stripe_price_id~'^price_[A-Za-z0-9]+$'),
 old_seats integer NOT NULL CHECK(old_seats BETWEEN 5 AND 100000),
 requested_seats integer NOT NULL CHECK(requested_seats BETWEEN 5 AND 100000),
 direction text NOT NULL CHECK(direction IN ('increase','decrease')),
 current_paid_through timestamptz NOT NULL,
 provider_estimate_cents bigint,
 consent_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 submitted_at timestamptz NOT NULL DEFAULT now(),
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 UNIQUE(organization_id,operation_key),
 UNIQUE(request_id,organization_id),
 FOREIGN KEY (quote_id,organization_id)
  REFERENCES public.enterprise_modular_quotes(id,organization_id) ON DELETE RESTRICT,
 CHECK(
  (direction='increase' AND requested_seats>old_seats
    AND provider_estimate_cents IS NOT NULL AND provider_estimate_cents>=0)
  OR
  (direction='decrease' AND requested_seats<old_seats
    AND provider_estimate_cents IS NULL)
 )
);

CREATE TABLE IF NOT EXISTS public.enterprise_modular_qa_seat_change_reviews (
 request_id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 FOREIGN KEY (request_id,organization_id)
  REFERENCES public.enterprise_modular_qa_seat_change_requests(request_id,organization_id)
  ON DELETE RESTRICT,
 operation_key uuid NOT NULL,
 review_kind text NOT NULL CHECK(review_kind IN ('approve_for_qa_review','reject')),
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 rejection_reason text,
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,operation_key),
 CHECK(
  (review_kind='approve_for_qa_review' AND rejection_reason IS NULL)
  OR
  (review_kind='reject' AND char_length(rejection_reason) BETWEEN 10 AND 500)
 )
);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_change_org_idx
 ON public.enterprise_modular_qa_seat_change_requests(organization_id,submitted_at DESC);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_change_quote_idx
 ON public.enterprise_modular_qa_seat_change_requests(quote_id,organization_id);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_change_owner_fk_idx
 ON public.enterprise_modular_qa_seat_change_reviews(owner_id);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_change_consent_fk_idx
 ON public.enterprise_modular_qa_seat_change_requests(consent_by);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_change_review_org_idx
 ON public.enterprise_modular_qa_seat_change_reviews(organization_id,reviewed_at DESC);

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_change_append_only()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 RAISE EXCEPTION 'QA_SEAT_CHANGE_APPEND_ONLY' USING ERRCODE='23514';
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_append_only()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS qa_seat_change_requests_append_only
 ON public.enterprise_modular_qa_seat_change_requests;
CREATE TRIGGER qa_seat_change_requests_append_only
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_seat_change_requests
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_qa_seat_change_append_only();
DROP TRIGGER IF EXISTS qa_seat_change_reviews_append_only
 ON public.enterprise_modular_qa_seat_change_reviews;
CREATE TRIGGER qa_seat_change_reviews_append_only
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_seat_change_reviews
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_qa_seat_change_append_only();

ALTER TABLE public.enterprise_modular_qa_seat_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_modular_qa_seat_change_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enterprise_modular_qa_seat_change_requests FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.enterprise_modular_qa_seat_change_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.enterprise_modular_qa_seat_change_requests TO service_role;
GRANT SELECT,INSERT ON public.enterprise_modular_qa_seat_change_reviews TO service_role;

-- One transaction; server-authenticated actor rechecked independently in DB.
-- A retry of the same operation key must have the exact same payload.
CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_change_submit(
 p_request uuid,p_org uuid,p_quote uuid,p_quote_revision integer,
 p_operation uuid,p_session text,p_subscription text,p_price text,
 p_old_seats integer,p_requested_seats integer,
 p_paid_through timestamptz,p_estimate_cents bigint,p_actor uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_current public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
 v_direction text;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_quote IS NULL OR
    p_operation IS NULL OR p_actor IS NULL OR
    p_quote_revision IS NULL OR p_quote_revision<1 OR
    p_old_seats IS NULL OR p_old_seats NOT BETWEEN 5 AND 100000 OR
    p_requested_seats IS NULL OR p_requested_seats NOT BETWEEN 5 AND 100000 OR
    p_old_seats=p_requested_seats OR
    p_session IS NULL OR p_session !~ '^cs_test_[A-Za-z0-9]+
    p_paid_through IS NULL OR p_paid_through<=clock_timestamp()
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_INVALID_REQUEST'; END IF;
 v_direction := CASE WHEN p_requested_seats>p_old_seats THEN 'increase' ELSE 'decrease' END;
 IF (v_direction='increase' AND (p_estimate_cents IS NULL OR p_estimate_cents<0))
    OR (v_direction='decrease' AND p_estimate_cents IS NOT NULL)
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_ESTIMATE_INVALID'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.organization_memberships m
  WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active
    AND m.role IN ('owner','admin')
 ) OR EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
  WHERE i.organization_id=p_org AND i.enabled
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_MANAGER_DENIED'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=p_quote AND q.organization_id=p_org
    AND q.current_state='owner_approved'
    AND q.current_revision=p_quote_revision
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_NOT_APPROVED'; END IF;
 -- A matching immutable TEST invoice from the CURRENT Stripe annual term
 -- is required. A paid invoice from a prior period is insufficient.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.organization_id=p_org AND t.quote_id=p_quote
    AND t.quote_revision=p_quote_revision
    AND t.checkout_session_id=p_session
    AND t.stripe_subscription_id=p_subscription
    AND t.stripe_price_id=p_price AND t.seat_count=p_old_seats
    AND t.paid_through>=p_paid_through AND t.stripe_livemode=false
    AND t.evidence_kind IN ('paid_test','renewal_paid_test')
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED'; END IF;
 -- Serialize concurrent requests for the same subscription without changing it.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(p_subscription,0)
 );
 SELECT * INTO v_current FROM public.enterprise_modular_qa_seat_change_requests
  WHERE organization_id=p_org AND operation_key=p_operation FOR UPDATE;
 IF FOUND THEN
  IF v_current.request_id=p_request AND v_current.quote_id=p_quote
     AND v_current.quote_revision=p_quote_revision
     AND v_current.stripe_checkout_session_id=p_session
     AND v_current.stripe_subscription_id=p_subscription
     AND v_current.stripe_price_id=p_price
     AND v_current.old_seats=p_old_seats
     AND v_current.requested_seats=p_requested_seats
     AND v_current.current_paid_through=p_paid_through
     AND v_current.provider_estimate_cents IS NOT DISTINCT FROM p_estimate_cents
     AND v_current.consent_by=p_actor
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status','submitted','replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_IDEMPOTENCY_CONFLICT';
 END IF;
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_change_requests r
   LEFT JOIN public.enterprise_modular_qa_seat_change_reviews d
    ON d.request_id=r.request_id
  WHERE r.stripe_subscription_id=p_subscription AND
   (d.request_id IS NULL OR d.review_kind<>'reject')
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_PENDING_REQUEST_EXISTS'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_requests(
  request_id,organization_id,quote_id,quote_revision,operation_key,
  stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,
  old_seats,requested_seats,direction,current_paid_through,
  provider_estimate_cents,consent_by
 ) VALUES (
  p_request,p_org,p_quote,p_quote_revision,p_operation,
  p_session,p_subscription,p_price,p_old_seats,p_requested_seats,
  v_direction,p_paid_through,p_estimate_cents,p_actor
 );
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status','submitted','replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) TO service_role;

-- Review decision is immutable and can never apply seats, billing or access.
CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_change_decide(
 p_request uuid,p_org uuid,p_operation uuid,p_actor uuid,p_decision text,
 p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_request public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
 v_prior public.enterprise_modular_qa_seat_change_reviews%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_operation IS NULL OR p_actor IS NULL
    OR p_decision IS NULL OR
    p_decision NOT IN ('approve_for_qa_review','reject') THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_INVALID';
 END IF;
 IF (p_decision='reject' AND
      (p_reason IS NULL OR char_length(p_reason) NOT BETWEEN 10 AND 500))
    OR (p_decision='approve_for_qa_review' AND p_reason IS NOT NULL) THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REASON_INVALID';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
   JOIN public.organization_memberships m
    ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
   JOIN public.profiles p ON p.id=i.platform_owner_id
  WHERE i.platform_owner_id=p_actor AND i.enabled
   AND m.active AND m.role='owner'
   AND p.status='active' AND p.role='owner'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_OWNER_DENIED'; END IF;
 SELECT * INTO v_request FROM public.enterprise_modular_qa_seat_change_requests
  WHERE request_id=p_request AND organization_id=p_org FOR SHARE;
 IF NOT FOUND OR v_request.consent_by=p_actor THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REQUEST_UNAVAILABLE';
 END IF;
 -- The quote must still match the immutable approved commercial revision.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=v_request.quote_id AND q.organization_id=p_org
   AND q.current_revision=v_request.quote_revision
   AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_STALE'; END IF;
 SELECT * INTO v_prior FROM public.enterprise_modular_qa_seat_change_reviews
  WHERE request_id=p_request FOR UPDATE;
 IF FOUND THEN
  IF v_prior.organization_id=p_org AND v_prior.operation_key=p_operation
   AND v_prior.owner_id=p_actor AND v_prior.review_kind=p_decision
   AND v_prior.rejection_reason IS NOT DISTINCT FROM p_reason
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status',CASE WHEN p_decision='reject' THEN 'rejected'
     ELSE 'approved_for_qa_review' END,'replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_CONFLICT';
 END IF;
 -- Review cannot be issued after the paid period ended or the quote aged
 -- beyond a short QA review window. No billing or entitlement is touched.
 IF v_request.current_paid_through<=clock_timestamp() OR
    v_request.submitted_at<clock_timestamp()-interval '15 days' THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_EXPIRED';
 END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_reviews(
  request_id,organization_id,operation_key,review_kind,owner_id,rejection_reason
 ) VALUES(p_request,p_org,p_operation,p_decision,p_actor,p_reason);
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status',CASE WHEN p_decision='reject' THEN 'rejected'
    ELSE 'approved_for_qa_review' END,'replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) TO service_role;

COMMIT;
 OR
    p_subscription IS NULL OR p_subscription !~ '^sub_[A-Za-z0-9]+
    p_paid_through IS NULL OR p_paid_through<=clock_timestamp()
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_INVALID_REQUEST'; END IF;
 v_direction := CASE WHEN p_requested_seats>p_old_seats THEN 'increase' ELSE 'decrease' END;
 IF (v_direction='increase' AND (p_estimate_cents IS NULL OR p_estimate_cents<0))
    OR (v_direction='decrease' AND p_estimate_cents IS NOT NULL)
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_ESTIMATE_INVALID'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.organization_memberships m
  WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active
    AND m.role IN ('owner','admin')
 ) OR EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
  WHERE i.organization_id=p_org AND i.enabled
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_MANAGER_DENIED'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=p_quote AND q.organization_id=p_org
    AND q.current_state='owner_approved'
    AND q.current_revision=p_quote_revision
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_NOT_APPROVED'; END IF;
 -- A matching immutable TEST invoice from the CURRENT Stripe annual term
 -- is required. A paid invoice from a prior period is insufficient.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.organization_id=p_org AND t.quote_id=p_quote
    AND t.quote_revision=p_quote_revision
    AND t.checkout_session_id=p_session
    AND t.stripe_subscription_id=p_subscription
    AND t.stripe_price_id=p_price AND t.seat_count=p_old_seats
    AND t.paid_through>=p_paid_through AND t.stripe_livemode=false
    AND t.evidence_kind IN ('paid_test','renewal_paid_test')
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED'; END IF;
 -- Serialize concurrent requests for the same subscription without changing it.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(p_subscription,0)
 );
 SELECT * INTO v_current FROM public.enterprise_modular_qa_seat_change_requests
  WHERE organization_id=p_org AND operation_key=p_operation FOR UPDATE;
 IF FOUND THEN
  IF v_current.request_id=p_request AND v_current.quote_id=p_quote
     AND v_current.quote_revision=p_quote_revision
     AND v_current.stripe_checkout_session_id=p_session
     AND v_current.stripe_subscription_id=p_subscription
     AND v_current.stripe_price_id=p_price
     AND v_current.old_seats=p_old_seats
     AND v_current.requested_seats=p_requested_seats
     AND v_current.current_paid_through=p_paid_through
     AND v_current.provider_estimate_cents IS NOT DISTINCT FROM p_estimate_cents
     AND v_current.consent_by=p_actor
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status','submitted','replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_IDEMPOTENCY_CONFLICT';
 END IF;
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_change_requests r
   LEFT JOIN public.enterprise_modular_qa_seat_change_reviews d
    ON d.request_id=r.request_id
  WHERE r.stripe_subscription_id=p_subscription AND d.request_id IS NULL
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_PENDING_REQUEST_EXISTS'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_requests(
  request_id,organization_id,quote_id,quote_revision,operation_key,
  stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,
  old_seats,requested_seats,direction,current_paid_through,
  provider_estimate_cents,consent_by
 ) VALUES (
  p_request,p_org,p_quote,p_quote_revision,p_operation,
  p_session,p_subscription,p_price,p_old_seats,p_requested_seats,
  v_direction,p_paid_through,p_estimate_cents,p_actor
 );
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status','submitted','replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) TO service_role;

-- Review decision is immutable and can never apply seats, billing or access.
CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_change_decide(
 p_request uuid,p_org uuid,p_operation uuid,p_actor uuid,p_decision text,
 p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_request public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
 v_prior public.enterprise_modular_qa_seat_change_reviews%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_operation IS NULL OR p_actor IS NULL
    OR p_decision NOT IN ('approve_for_qa_review','reject') THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_INVALID';
 END IF;
 IF (p_decision='reject' AND
      (p_reason IS NULL OR char_length(p_reason) NOT BETWEEN 10 AND 500))
    OR (p_decision='approve_for_qa_review' AND p_reason IS NOT NULL) THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REASON_INVALID';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
   JOIN public.organization_memberships m
    ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
   JOIN public.profiles p ON p.id=i.platform_owner_id
  WHERE i.platform_owner_id=p_actor AND i.enabled
   AND m.active AND m.role='owner'
   AND p.status='active' AND p.role='owner'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_OWNER_DENIED'; END IF;
 SELECT * INTO v_request FROM public.enterprise_modular_qa_seat_change_requests
  WHERE request_id=p_request AND organization_id=p_org FOR SHARE;
 IF NOT FOUND OR v_request.consent_by=p_actor THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REQUEST_UNAVAILABLE';
 END IF;
 -- The quote must still match the immutable approved commercial revision.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=v_request.quote_id AND q.organization_id=p_org
   AND q.current_revision=v_request.quote_revision
   AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_STALE'; END IF;
 SELECT * INTO v_prior FROM public.enterprise_modular_qa_seat_change_reviews
  WHERE request_id=p_request FOR UPDATE;
 IF FOUND THEN
  IF v_prior.organization_id=p_org AND v_prior.operation_key=p_operation
   AND v_prior.owner_id=p_actor AND v_prior.review_kind=p_decision
   AND v_prior.rejection_reason IS NOT DISTINCT FROM p_reason
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status',CASE WHEN p_decision='reject' THEN 'rejected'
     ELSE 'approved_for_qa_review' END,'replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_CONFLICT';
 END IF;
 -- Review cannot be issued after the paid period ended or the quote aged
 -- beyond a short QA review window. No billing or entitlement is touched.
 IF v_request.current_paid_through<=clock_timestamp() OR
    v_request.submitted_at<clock_timestamp()-interval '15 days' THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_EXPIRED';
 END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_reviews(
  request_id,organization_id,operation_key,review_kind,owner_id,rejection_reason
 ) VALUES(p_request,p_org,p_operation,p_decision,p_actor,p_reason);
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status',CASE WHEN p_decision='reject' THEN 'rejected'
    ELSE 'approved_for_qa_review' END,'replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) TO service_role;

COMMIT;
 OR
    p_price IS NULL OR p_price !~ '^price_[A-Za-z0-9]+
    p_paid_through IS NULL OR p_paid_through<=clock_timestamp()
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_INVALID_REQUEST'; END IF;
 v_direction := CASE WHEN p_requested_seats>p_old_seats THEN 'increase' ELSE 'decrease' END;
 IF (v_direction='increase' AND (p_estimate_cents IS NULL OR p_estimate_cents<0))
    OR (v_direction='decrease' AND p_estimate_cents IS NOT NULL)
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_ESTIMATE_INVALID'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.organization_memberships m
  WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active
    AND m.role IN ('owner','admin')
 ) OR EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
  WHERE i.organization_id=p_org AND i.enabled
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_MANAGER_DENIED'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=p_quote AND q.organization_id=p_org
    AND q.current_state='owner_approved'
    AND q.current_revision=p_quote_revision
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_NOT_APPROVED'; END IF;
 -- A matching immutable TEST invoice from the CURRENT Stripe annual term
 -- is required. A paid invoice from a prior period is insufficient.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.organization_id=p_org AND t.quote_id=p_quote
    AND t.quote_revision=p_quote_revision
    AND t.checkout_session_id=p_session
    AND t.stripe_subscription_id=p_subscription
    AND t.stripe_price_id=p_price AND t.seat_count=p_old_seats
    AND t.paid_through>=p_paid_through AND t.stripe_livemode=false
    AND t.evidence_kind IN ('paid_test','renewal_paid_test')
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED'; END IF;
 -- Serialize concurrent requests for the same subscription without changing it.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(p_subscription,0)
 );
 SELECT * INTO v_current FROM public.enterprise_modular_qa_seat_change_requests
  WHERE organization_id=p_org AND operation_key=p_operation FOR UPDATE;
 IF FOUND THEN
  IF v_current.request_id=p_request AND v_current.quote_id=p_quote
     AND v_current.quote_revision=p_quote_revision
     AND v_current.stripe_checkout_session_id=p_session
     AND v_current.stripe_subscription_id=p_subscription
     AND v_current.stripe_price_id=p_price
     AND v_current.old_seats=p_old_seats
     AND v_current.requested_seats=p_requested_seats
     AND v_current.current_paid_through=p_paid_through
     AND v_current.provider_estimate_cents IS NOT DISTINCT FROM p_estimate_cents
     AND v_current.consent_by=p_actor
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status','submitted','replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_IDEMPOTENCY_CONFLICT';
 END IF;
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_change_requests r
   LEFT JOIN public.enterprise_modular_qa_seat_change_reviews d
    ON d.request_id=r.request_id
  WHERE r.stripe_subscription_id=p_subscription AND d.request_id IS NULL
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_PENDING_REQUEST_EXISTS'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_requests(
  request_id,organization_id,quote_id,quote_revision,operation_key,
  stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,
  old_seats,requested_seats,direction,current_paid_through,
  provider_estimate_cents,consent_by
 ) VALUES (
  p_request,p_org,p_quote,p_quote_revision,p_operation,
  p_session,p_subscription,p_price,p_old_seats,p_requested_seats,
  v_direction,p_paid_through,p_estimate_cents,p_actor
 );
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status','submitted','replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) TO service_role;

-- Review decision is immutable and can never apply seats, billing or access.
CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_change_decide(
 p_request uuid,p_org uuid,p_operation uuid,p_actor uuid,p_decision text,
 p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_request public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
 v_prior public.enterprise_modular_qa_seat_change_reviews%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_operation IS NULL OR p_actor IS NULL
    OR p_decision NOT IN ('approve_for_qa_review','reject') THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_INVALID';
 END IF;
 IF (p_decision='reject' AND
      (p_reason IS NULL OR char_length(p_reason) NOT BETWEEN 10 AND 500))
    OR (p_decision='approve_for_qa_review' AND p_reason IS NOT NULL) THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REASON_INVALID';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
   JOIN public.organization_memberships m
    ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
   JOIN public.profiles p ON p.id=i.platform_owner_id
  WHERE i.platform_owner_id=p_actor AND i.enabled
   AND m.active AND m.role='owner'
   AND p.status='active' AND p.role='owner'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_OWNER_DENIED'; END IF;
 SELECT * INTO v_request FROM public.enterprise_modular_qa_seat_change_requests
  WHERE request_id=p_request AND organization_id=p_org FOR SHARE;
 IF NOT FOUND OR v_request.consent_by=p_actor THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REQUEST_UNAVAILABLE';
 END IF;
 -- The quote must still match the immutable approved commercial revision.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=v_request.quote_id AND q.organization_id=p_org
   AND q.current_revision=v_request.quote_revision
   AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_STALE'; END IF;
 SELECT * INTO v_prior FROM public.enterprise_modular_qa_seat_change_reviews
  WHERE request_id=p_request FOR UPDATE;
 IF FOUND THEN
  IF v_prior.organization_id=p_org AND v_prior.operation_key=p_operation
   AND v_prior.owner_id=p_actor AND v_prior.review_kind=p_decision
   AND v_prior.rejection_reason IS NOT DISTINCT FROM p_reason
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status',CASE WHEN p_decision='reject' THEN 'rejected'
     ELSE 'approved_for_qa_review' END,'replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_CONFLICT';
 END IF;
 -- Review cannot be issued after the paid period ended or the quote aged
 -- beyond a short QA review window. No billing or entitlement is touched.
 IF v_request.current_paid_through<=clock_timestamp() OR
    v_request.submitted_at<clock_timestamp()-interval '15 days' THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_EXPIRED';
 END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_reviews(
  request_id,organization_id,operation_key,review_kind,owner_id,rejection_reason
 ) VALUES(p_request,p_org,p_operation,p_decision,p_actor,p_reason);
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status',CASE WHEN p_decision='reject' THEN 'rejected'
    ELSE 'approved_for_qa_review' END,'replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) TO service_role;

COMMIT;
 OR
    p_paid_through IS NULL OR p_paid_through<=clock_timestamp()
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_INVALID_REQUEST'; END IF;
 v_direction := CASE WHEN p_requested_seats>p_old_seats THEN 'increase' ELSE 'decrease' END;
 IF (v_direction='increase' AND (p_estimate_cents IS NULL OR p_estimate_cents<0))
    OR (v_direction='decrease' AND p_estimate_cents IS NOT NULL)
 THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_ESTIMATE_INVALID'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.organization_memberships m
  WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active
    AND m.role IN ('owner','admin')
 ) OR EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
  WHERE i.organization_id=p_org AND i.enabled
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_MANAGER_DENIED'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=p_quote AND q.organization_id=p_org
    AND q.current_state='owner_approved'
    AND q.current_revision=p_quote_revision
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_NOT_APPROVED'; END IF;
 -- A matching immutable TEST invoice from the CURRENT Stripe annual term
 -- is required. A paid invoice from a prior period is insufficient.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.organization_id=p_org AND t.quote_id=p_quote
    AND t.quote_revision=p_quote_revision
    AND t.checkout_session_id=p_session
    AND t.stripe_subscription_id=p_subscription
    AND t.stripe_price_id=p_price AND t.seat_count=p_old_seats
    AND t.paid_through>=p_paid_through AND t.stripe_livemode=false
    AND t.evidence_kind IN ('paid_test','renewal_paid_test')
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED'; END IF;
 -- Serialize concurrent requests for the same subscription without changing it.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(p_subscription,0)
 );
 SELECT * INTO v_current FROM public.enterprise_modular_qa_seat_change_requests
  WHERE organization_id=p_org AND operation_key=p_operation FOR UPDATE;
 IF FOUND THEN
  IF v_current.request_id=p_request AND v_current.quote_id=p_quote
     AND v_current.quote_revision=p_quote_revision
     AND v_current.stripe_checkout_session_id=p_session
     AND v_current.stripe_subscription_id=p_subscription
     AND v_current.stripe_price_id=p_price
     AND v_current.old_seats=p_old_seats
     AND v_current.requested_seats=p_requested_seats
     AND v_current.current_paid_through=p_paid_through
     AND v_current.provider_estimate_cents IS NOT DISTINCT FROM p_estimate_cents
     AND v_current.consent_by=p_actor
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status','submitted','replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_IDEMPOTENCY_CONFLICT';
 END IF;
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_change_requests r
   LEFT JOIN public.enterprise_modular_qa_seat_change_reviews d
    ON d.request_id=r.request_id
  WHERE r.stripe_subscription_id=p_subscription AND d.request_id IS NULL
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_PENDING_REQUEST_EXISTS'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_requests(
  request_id,organization_id,quote_id,quote_revision,operation_key,
  stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,
  old_seats,requested_seats,direction,current_paid_through,
  provider_estimate_cents,consent_by
 ) VALUES (
  p_request,p_org,p_quote,p_quote_revision,p_operation,
  p_session,p_subscription,p_price,p_old_seats,p_requested_seats,
  v_direction,p_paid_through,p_estimate_cents,p_actor
 );
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status','submitted','replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_submit(
 uuid,uuid,uuid,integer,uuid,text,text,text,integer,integer,timestamptz,bigint,uuid
) TO service_role;

-- Review decision is immutable and can never apply seats, billing or access.
CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_change_decide(
 p_request uuid,p_org uuid,p_operation uuid,p_actor uuid,p_decision text,
 p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_request public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
 v_prior public.enterprise_modular_qa_seat_change_reviews%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_operation IS NULL OR p_actor IS NULL
    OR p_decision NOT IN ('approve_for_qa_review','reject') THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_INVALID';
 END IF;
 IF (p_decision='reject' AND
      (p_reason IS NULL OR char_length(p_reason) NOT BETWEEN 10 AND 500))
    OR (p_decision='approve_for_qa_review' AND p_reason IS NOT NULL) THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REASON_INVALID';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
   JOIN public.organization_memberships m
    ON m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
   JOIN public.profiles p ON p.id=i.platform_owner_id
  WHERE i.platform_owner_id=p_actor AND i.enabled
   AND m.active AND m.role='owner'
   AND p.status='active' AND p.role='owner'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_OWNER_DENIED'; END IF;
 SELECT * INTO v_request FROM public.enterprise_modular_qa_seat_change_requests
  WHERE request_id=p_request AND organization_id=p_org FOR SHARE;
 IF NOT FOUND OR v_request.consent_by=p_actor THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REQUEST_UNAVAILABLE';
 END IF;
 -- The quote must still match the immutable approved commercial revision.
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=v_request.quote_id AND q.organization_id=p_org
   AND q.current_revision=v_request.quote_revision
   AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_CHANGE_QUOTE_STALE'; END IF;
 SELECT * INTO v_prior FROM public.enterprise_modular_qa_seat_change_reviews
  WHERE request_id=p_request FOR UPDATE;
 IF FOUND THEN
  IF v_prior.organization_id=p_org AND v_prior.operation_key=p_operation
   AND v_prior.owner_id=p_actor AND v_prior.review_kind=p_decision
   AND v_prior.rejection_reason IS NOT DISTINCT FROM p_reason
  THEN RETURN pg_catalog.jsonb_build_object('requestId',p_request,
   'status',CASE WHEN p_decision='reject' THEN 'rejected'
     ELSE 'approved_for_qa_review' END,'replayed',true,'canApply',false); END IF;
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_CONFLICT';
 END IF;
 -- Review cannot be issued after the paid period ended or the quote aged
 -- beyond a short QA review window. No billing or entitlement is touched.
 IF v_request.current_paid_through<=clock_timestamp() OR
    v_request.submitted_at<clock_timestamp()-interval '15 days' THEN
  RAISE EXCEPTION 'QA_SEAT_CHANGE_REVIEW_EXPIRED';
 END IF;
 INSERT INTO public.enterprise_modular_qa_seat_change_reviews(
  request_id,organization_id,operation_key,review_kind,owner_id,rejection_reason
 ) VALUES(p_request,p_org,p_operation,p_decision,p_actor,p_reason);
 RETURN pg_catalog.jsonb_build_object('requestId',p_request,
  'status',CASE WHEN p_decision='reject' THEN 'rejected'
    ELSE 'approved_for_qa_review' END,'replayed',false,'canApply',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_change_decide(
 uuid,uuid,uuid,uuid,text,text
) TO service_role;

COMMIT;
