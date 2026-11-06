-- QA-ONLY additive migration, NOT a production release and NOT a billing switch.
-- Introduces an independent v2 ledger for a SECOND (or later) increase.
-- Existing v1 UNIQUE(subscription_id) and all existing grants stay unchanged.
-- This function deliberately returns mayCallStripe:false pending signed v2
-- webhook implementation, external Stripe TEST verification and approval.
BEGIN;

CREATE TABLE public.enterprise_modular_qa_seat_v2_requests (
 request_id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK (quote_revision>=1),
 sequence_no integer NOT NULL CHECK(sequence_no BETWEEN 2 AND 100),
 operation_key uuid NOT NULL,
 consent_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 stripe_checkout_session_id text NOT NULL CHECK(stripe_checkout_session_id~'^cs_test_[A-Za-z0-9]+$'),
 stripe_subscription_id text NOT NULL CHECK(stripe_subscription_id~'^sub_[A-Za-z0-9]+$'),
 stripe_price_id text NOT NULL CHECK(stripe_price_id~'^price_[A-Za-z0-9]+$'),
 base_annual_invoice_id text NOT NULL CHECK(base_annual_invoice_id~'^in_[A-Za-z0-9]+$'),
 predecessor_invoice_id text NOT NULL CHECK(predecessor_invoice_id~'^in_[A-Za-z0-9]+$'),
 old_seats integer NOT NULL CHECK(old_seats BETWEEN 6 AND 100000),
 requested_seats integer NOT NULL CHECK(requested_seats BETWEEN 6 AND 100000),
 paid_through timestamptz NOT NULL,
 approved_maximum_cents bigint NOT NULL CHECK(approved_maximum_cents>0),
 submitted_at timestamptz NOT NULL DEFAULT now(),
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 UNIQUE(organization_id,operation_key),
 UNIQUE(request_id,organization_id),
 FOREIGN KEY(quote_id,organization_id)
 REFERENCES public.enterprise_modular_quotes(id,organization_id) ON DELETE RESTRICT,
 CHECK(requested_seats>old_seats),
 CHECK(predecessor_invoice_id<>base_annual_invoice_id)
);
CREATE INDEX enterprise_qa_seat_v2_req_sub_seq_idx ON
 public.enterprise_modular_qa_seat_v2_requests(stripe_subscription_id,sequence_no);

CREATE TABLE public.enterprise_modular_qa_seat_v2_reviews (
 request_id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 operation_key uuid NOT NULL,
 review_kind text NOT NULL CHECK(review_kind IN ('approve_for_qa_review','reject')),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 rejection_reason text,
 UNIQUE(organization_id,operation_key),
 FOREIGN KEY(request_id,organization_id) REFERENCES
  public.enterprise_modular_qa_seat_v2_requests(request_id,organization_id)
 ON DELETE RESTRICT,
 CHECK((review_kind='approve_for_qa_review' AND rejection_reason IS NULL)
    OR (review_kind='reject' AND char_length(rejection_reason) BETWEEN 10 AND 500))
);

CREATE TABLE public.enterprise_modular_qa_seat_v2_reservations (
 request_id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>=1),
 sequence_no integer NOT NULL CHECK(sequence_no BETWEEN 2 AND 100),
 stripe_subscription_id text NOT NULL CHECK(stripe_subscription_id~'^sub_[A-Za-z0-9]+$'),
 stripe_price_id text NOT NULL CHECK(stripe_price_id~'^price_[A-Za-z0-9]+$'),
 base_annual_invoice_id text NOT NULL CHECK(base_annual_invoice_id~'^in_[A-Za-z0-9]+$'),
 predecessor_invoice_id text NOT NULL CHECK(predecessor_invoice_id~'^in_[A-Za-z0-9]+$'),
 old_seats integer NOT NULL CHECK(old_seats BETWEEN 6 AND 100000),
 requested_seats integer NOT NULL CHECK(requested_seats BETWEEN 6 AND 100000),
 operation_key uuid NOT NULL,
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 expected_provider_cents bigint NOT NULL CHECK(expected_provider_cents>0),
 reserved_at timestamptz NOT NULL DEFAULT now(),
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 UNIQUE(stripe_subscription_id,sequence_no),
 UNIQUE(organization_id,operation_key),
 UNIQUE(request_id,organization_id),
 FOREIGN KEY(request_id,organization_id) REFERENCES
  public.enterprise_modular_qa_seat_v2_requests(request_id,organization_id)
  ON DELETE RESTRICT,
 FOREIGN KEY(quote_id,organization_id) REFERENCES
  public.enterprise_modular_quotes(id,organization_id) ON DELETE RESTRICT,
 CHECK(requested_seats>old_seats)
);
CREATE INDEX enterprise_qa_seat_v2_reservation_sub_idx ON
 public.enterprise_modular_qa_seat_v2_reservations(stripe_subscription_id,reserved_at DESC);

-- A separate append-only signed invoice ledger, NOT currently writable by
-- application code. A future verified Stripe TEST webhook must first exist.
CREATE TABLE public.enterprise_modular_qa_seat_v2_receipts (
 stripe_event_id text PRIMARY KEY CHECK(stripe_event_id~'^evt_[A-Za-z0-9]+$'),
 stripe_invoice_id text NOT NULL UNIQUE CHECK(stripe_invoice_id~'^in_[A-Za-z0-9]+$'),
 request_id uuid NOT NULL UNIQUE REFERENCES
  public.enterprise_modular_qa_seat_v2_reservations(request_id) ON DELETE RESTRICT,
 organization_id uuid NOT NULL,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>=1),
 sequence_no integer NOT NULL CHECK(sequence_no BETWEEN 2 AND 100),
 stripe_subscription_id text NOT NULL CHECK(stripe_subscription_id~'^sub_[A-Za-z0-9]+$'),
 stripe_price_id text NOT NULL CHECK(stripe_price_id~'^price_[A-Za-z0-9]+$'),
 base_annual_invoice_id text NOT NULL CHECK(base_annual_invoice_id~'^in_[A-Za-z0-9]+$'),
 predecessor_invoice_id text NOT NULL CHECK(predecessor_invoice_id~'^in_[A-Za-z0-9]+$'),
 old_seats integer NOT NULL CHECK(old_seats BETWEEN 6 AND 100000),
 requested_seats integer NOT NULL CHECK(requested_seats BETWEEN 6 AND 100000),
 paid_through timestamptz NOT NULL,
 invoice_paid_at timestamptz NOT NULL,
 event_created_at timestamptz NOT NULL,
 amount_due_cents bigint NOT NULL CHECK(amount_due_cents>0),
 amount_paid_cents bigint NOT NULL CHECK(amount_paid_cents>0),
 currency text NOT NULL DEFAULT 'mxn' CHECK(currency='mxn'),
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 evidence_kind text NOT NULL DEFAULT 'seat_increase_v2_paid_test'
  CHECK(evidence_kind='seat_increase_v2_paid_test'),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(stripe_subscription_id,sequence_no),
 FOREIGN KEY(request_id,organization_id) REFERENCES
  public.enterprise_modular_qa_seat_v2_reservations(request_id,organization_id)
  ON DELETE RESTRICT,
 FOREIGN KEY(quote_id,organization_id) REFERENCES
  public.enterprise_modular_quotes(id,organization_id) ON DELETE RESTRICT,
 CHECK(requested_seats>old_seats),
 CHECK(amount_paid_cents=amount_due_cents),
 CHECK(invoice_paid_at<=event_created_at),
 CHECK(stripe_invoice_id<>predecessor_invoice_id)
);
CREATE INDEX enterprise_qa_seat_v2_receipt_sub_idx ON
 public.enterprise_modular_qa_seat_v2_receipts(stripe_subscription_id,sequence_no DESC);

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_v2_append_only()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 RAISE EXCEPTION 'QA_SEAT_V2_IMMUTABLE' USING ERRCODE='23514';
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_v2_append_only() FROM PUBLIC,anon,authenticated;

CREATE TRIGGER enterprise_qa_seat_v2_request_immutable
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_seat_v2_requests
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_qa_seat_v2_append_only();
CREATE TRIGGER enterprise_qa_seat_v2_review_immutable
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_seat_v2_reviews
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_qa_seat_v2_append_only();
CREATE TRIGGER enterprise_qa_seat_v2_reservation_immutable
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_seat_v2_reservations
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_qa_seat_v2_append_only();
CREATE TRIGGER enterprise_qa_seat_v2_receipt_immutable
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_seat_v2_receipts
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_qa_seat_v2_append_only();

ALTER TABLE public.enterprise_modular_qa_seat_v2_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_modular_qa_seat_v2_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_modular_qa_seat_v2_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_modular_qa_seat_v2_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_requests FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_reviews FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_reservations FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_receipts FROM PUBLIC,anon,authenticated;
-- Supabase may grant service_role ALL by default on new public tables.
-- Explicit revocation is necessary: GRANT SELECT alone does NOT remove INSERT.
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_requests FROM service_role;
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_reviews FROM service_role;
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_reservations FROM service_role;
REVOKE ALL ON public.enterprise_modular_qa_seat_v2_receipts FROM service_role;
GRANT SELECT ON public.enterprise_modular_qa_seat_v2_requests TO service_role;
GRANT SELECT ON public.enterprise_modular_qa_seat_v2_reviews TO service_role;
GRANT SELECT,INSERT ON public.enterprise_modular_qa_seat_v2_reservations TO service_role;
GRANT SELECT ON public.enterprise_modular_qa_seat_v2_receipts TO service_role;
-- Deliberately no INSERT on v2 requests/reviews/receipts until separately
-- implemented manager submit, founder approve and signed event writer.
-- An exposed service_role secret must never be sent to a browser.

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_v2_reserve_review(
 p_request uuid,p_org uuid,p_quote uuid,p_revision integer,
 p_operation uuid,p_owner uuid,p_predecessor_invoice text,p_expected_cents bigint
) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_req public.enterprise_modular_qa_seat_v2_requests%ROWTYPE;
 v_owner public.enterprise_modular_qa_seat_v2_reviews%ROWTYPE;
 v_old public.enterprise_modular_qa_seat_v2_reservations%ROWTYPE;
 v_previous_seats integer;
 v_previous_invoice text;
 v_previous_paid_at timestamptz;
BEGIN
 IF p_request IS NULL OR p_org IS NULL OR p_quote IS NULL
    OR p_revision IS NULL OR p_revision<1
    OR p_operation IS NULL OR p_owner IS NULL
    OR p_predecessor_invoice IS NULL
    OR p_predecessor_invoice !~ '^in_[A-Za-z0-9]+$'
    OR p_expected_cents IS NULL OR p_expected_cents<=0
 THEN RAISE EXCEPTION 'QA_SEAT_V2_RESERVATION_INPUT_INVALID'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('qa-seat-v2:'||p_request::text,0));
 SELECT * INTO v_req FROM public.enterprise_modular_qa_seat_v2_requests
 WHERE request_id=p_request AND organization_id=p_org
  AND quote_id=p_quote AND quote_revision=p_revision FOR SHARE;
 IF NOT FOUND OR v_req.stripe_livemode<>false OR
    v_req.sequence_no<2 OR v_req.sequence_no>100 OR
    v_req.old_seats<6 OR v_req.requested_seats<=v_req.old_seats OR
    v_req.paid_through<=clock_timestamp() OR
    v_req.predecessor_invoice_id<>p_predecessor_invoice OR
    p_expected_cents>v_req.approved_maximum_cents
 THEN RAISE EXCEPTION 'QA_SEAT_V2_RESERVATION_REQUEST_INVALID'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_req.stripe_subscription_id,0));
 IF NOT EXISTS (
  SELECT 1 FROM public.platform_internal_organizations i
   JOIN public.organization_memberships m ON
    m.organization_id=i.organization_id AND m.user_id=i.platform_owner_id
   JOIN public.profiles p ON p.id=i.platform_owner_id
  WHERE i.platform_owner_id=p_owner AND i.enabled
   AND m.active AND m.role='owner' AND p.role='owner'
   AND p.status='active'
 ) OR v_req.consent_by=p_owner THEN
  RAISE EXCEPTION 'QA_SEAT_V2_OWNER_OR_CONSENT_INVALID'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.organization_memberships m
  WHERE m.organization_id=p_org AND m.user_id=v_req.consent_by
   AND m.active AND m.role IN ('owner','admin')
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_MANAGER_NOT_AUTHORIZED'; END IF;
 SELECT * INTO v_owner FROM public.enterprise_modular_qa_seat_v2_reviews
  WHERE request_id=p_request AND organization_id=p_org
   AND review_kind='approve_for_qa_review' FOR SHARE;
 IF NOT FOUND OR v_owner.owner_id<>p_owner OR
    v_owner.reviewed_at<clock_timestamp()-interval '15 days' OR
    v_owner.reviewed_at<v_req.submitted_at
 THEN RAISE EXCEPTION 'QA_SEAT_V2_FRESH_APPROVAL_REQUIRED'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=p_quote AND q.organization_id=p_org
   AND q.current_revision=p_revision AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_QUOTE_STALE'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.stripe_invoice_id=v_req.base_annual_invoice_id
   AND t.organization_id=p_org AND t.quote_id=p_quote
   AND t.quote_revision=p_revision
   AND t.stripe_subscription_id=v_req.stripe_subscription_id
   AND t.stripe_price_id=v_req.stripe_price_id
   AND t.checkout_session_id=v_req.stripe_checkout_session_id
   AND t.paid_through=v_req.paid_through
   AND t.seat_count<v_req.old_seats AND t.stripe_livemode=false
   AND t.evidence_kind IN ('paid_test','renewal_paid_test')
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_ANNUAL_TERM_UNVERIFIED'; END IF;
 IF v_req.sequence_no=2 THEN
  SELECT a.requested_seats,a.stripe_invoice_id,a.invoice_paid_at
  INTO v_previous_seats,v_previous_invoice,v_previous_paid_at
  FROM public.enterprise_modular_qa_seat_amendment_invoices a
   JOIN public.enterprise_modular_qa_seat_change_requests r
   ON r.request_id=a.request_id AND r.organization_id=a.organization_id
  WHERE a.stripe_invoice_id=v_req.predecessor_invoice_id
   AND a.organization_id=p_org AND a.quote_id=p_quote
   AND a.quote_revision=p_revision
   AND a.stripe_subscription_id=v_req.stripe_subscription_id
   AND a.annual_invoice_id=v_req.base_annual_invoice_id
   AND a.paid_through=v_req.paid_through
   AND r.stripe_price_id=v_req.stripe_price_id
   AND r.stripe_checkout_session_id=v_req.stripe_checkout_session_id
   AND a.stripe_livemode=false
  FOR SHARE OF a,r;
 ELSE
  SELECT r.requested_seats,r.stripe_invoice_id,r.invoice_paid_at
  INTO v_previous_seats,v_previous_invoice,v_previous_paid_at
  FROM public.enterprise_modular_qa_seat_v2_receipts r
  WHERE r.stripe_subscription_id=v_req.stripe_subscription_id
   AND r.sequence_no=v_req.sequence_no-1
   AND r.organization_id=p_org AND r.quote_id=p_quote
   AND r.quote_revision=p_revision
   AND r.stripe_price_id=v_req.stripe_price_id
   AND r.base_annual_invoice_id=v_req.base_annual_invoice_id
   AND r.paid_through=v_req.paid_through
   AND r.stripe_livemode=false
  FOR SHARE;
 END IF;
 IF v_previous_invoice IS NULL OR
    v_previous_invoice<>v_req.predecessor_invoice_id OR
    v_previous_seats<>v_req.old_seats OR
    v_previous_paid_at>v_req.submitted_at
 THEN RAISE EXCEPTION 'QA_SEAT_V2_SIGNED_PREDECESSOR_REQUIRED'; END IF;
 SELECT * INTO v_old FROM public.enterprise_modular_qa_seat_v2_reservations
 WHERE request_id=p_request FOR UPDATE;
 IF FOUND THEN
  IF v_old.organization_id=p_org AND v_old.quote_id=p_quote
   AND v_old.quote_revision=p_revision AND v_old.owner_id=p_owner
   AND v_old.operation_key=p_operation
   AND v_old.predecessor_invoice_id=p_predecessor_invoice
   AND v_old.expected_provider_cents=p_expected_cents
  THEN RETURN pg_catalog.jsonb_build_object(
   'reserved',true,'replayed',true,'mayCallStripe',false,
   'requestId',p_request,'sequence',v_req.sequence_no,
   'grantsEntitlements',false);
  END IF;
  RAISE EXCEPTION 'QA_SEAT_V2_RESERVATION_REPLAY_CONFLICT';
 END IF;
 -- An unknown result of any previous provider operation is a STOP.
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_v2_reservations x
  WHERE x.stripe_subscription_id=v_req.stripe_subscription_id
   AND (x.sequence_no>=v_req.sequence_no OR
     NOT EXISTS (
       SELECT 1 FROM public.enterprise_modular_qa_seat_v2_receipts paid
       WHERE paid.request_id=x.request_id
        AND paid.stripe_subscription_id=x.stripe_subscription_id
        AND paid.sequence_no=x.sequence_no
     ))
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_UNSETTLED_PREDECESSOR'; END IF;
 IF EXISTS(
  SELECT 1 FROM public.enterprise_modular_qa_seat_v2_requests x
   LEFT JOIN public.enterprise_modular_qa_seat_v2_reviews d
    ON d.request_id=x.request_id
  WHERE x.stripe_subscription_id=v_req.stripe_subscription_id
   AND x.sequence_no=v_req.sequence_no
   AND x.request_id<>p_request
   AND (d.request_id IS NULL OR d.review_kind<>'reject')
 ) THEN RAISE EXCEPTION 'QA_SEAT_V2_COMPETING_REQUEST'; END IF;
 INSERT INTO public.enterprise_modular_qa_seat_v2_reservations(
 request_id,organization_id,quote_id,quote_revision,sequence_no,
 stripe_subscription_id,stripe_price_id,base_annual_invoice_id,
 predecessor_invoice_id,old_seats,requested_seats,operation_key,
 owner_id,expected_provider_cents)
 VALUES(p_request,p_org,p_quote,p_revision,v_req.sequence_no,
 v_req.stripe_subscription_id,v_req.stripe_price_id,
 v_req.base_annual_invoice_id,v_req.predecessor_invoice_id,
 v_req.old_seats,v_req.requested_seats,p_operation,p_owner,p_expected_cents);
 RETURN pg_catalog.jsonb_build_object(
  'reserved',true,'replayed',false,'mayCallStripe',false,
  'requestId',p_request,'sequence',v_req.sequence_no,
  'grantsEntitlements',false);
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_v2_reserve_review(
 uuid,uuid,uuid,integer,uuid,uuid,text,bigint)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_qa_seat_v2_reserve_review(
 uuid,uuid,uuid,integer,uuid,uuid,text,bigint)
 TO service_role;
COMMIT;

-- This is NOT a live execution path. Further work: independently
-- authenticated QA manager submission and owner review RPCs, provider GET
-- reconciliation, signed v2 invoice.paid writer, sequential cycle renewals,
-- concurrency and replay tests. The SQL function cannot perform billing.
