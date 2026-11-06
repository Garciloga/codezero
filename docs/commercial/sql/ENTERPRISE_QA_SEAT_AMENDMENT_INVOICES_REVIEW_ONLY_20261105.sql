-- REVIEW ONLY / QA ONLY. DO NOT DEPLOY TO PRODUCTION.
-- Requires ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql, 
-- Requires ENTERPRISE_QA_SEAT_CHANGE_REQUESTS_REVIEW_ONLY_20261105.sql,
-- ENTERPRISE_TEST_PAID_TERMS_QA_ONLY_20261105.sql and a disposable
-- Supabase sandbox with existing organization, quote and TEST intent schema.
-- Only a Stripe-signature-verified SERVER may append observations.
-- This ledger is NOT a subscription, a new charge or an entitlement.
BEGIN;
CREATE TABLE IF NOT EXISTS public.enterprise_modular_qa_seat_amendment_invoices (
 stripe_event_id text PRIMARY KEY CHECK (stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
 stripe_invoice_id text NOT NULL UNIQUE CHECK (stripe_invoice_id ~ '^in_[A-Za-z0-9]+$'),
 request_id uuid NOT NULL UNIQUE,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK (quote_revision >= 1),
 stripe_subscription_id text NOT NULL CHECK (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
 annual_invoice_id text NOT NULL CHECK (annual_invoice_id ~ '^in_[A-Za-z0-9]+$'),
 original_seats integer NOT NULL CHECK (original_seats BETWEEN 5 AND 100000),
 requested_seats integer NOT NULL CHECK (requested_seats BETWEEN 5 AND 100000),
 event_created_at timestamptz NOT NULL,
 invoice_paid_at timestamptz NOT NULL,
 paid_through timestamptz NOT NULL,
 amount_due_cents bigint NOT NULL CHECK(amount_due_cents>0),
 amount_paid_cents bigint NOT NULL CHECK(amount_paid_cents>0),
 subtotal_cents bigint NOT NULL CHECK(subtotal_cents>=0),
 tax_cents bigint NOT NULL CHECK(tax_cents>=0),
 evidence_kind text NOT NULL DEFAULT 'seat_increase_paid_test'
   CHECK (evidence_kind='seat_increase_paid_test'),
 currency text NOT NULL DEFAULT 'mxn' CHECK(currency='mxn'),
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,organization_id)
   REFERENCES public.enterprise_modular_qa_seat_change_requests(request_id,organization_id)
   ON DELETE RESTRICT,
 CHECK(stripe_invoice_id<>annual_invoice_id),
 CHECK(original_seats<requested_seats),
 CHECK(amount_due_cents=amount_paid_cents),
 CHECK(amount_due_cents=subtotal_cents+tax_cents),
 CHECK(invoice_paid_at<=event_created_at)
);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_amendment_org_idx
 ON public.enterprise_modular_qa_seat_amendment_invoices(
 organization_id,quote_id,recorded_at DESC);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_amendment_annual_invoice_idx
 ON public.enterprise_modular_qa_seat_amendment_invoices(annual_invoice_id);
CREATE INDEX IF NOT EXISTS enterprise_qa_seat_amendment_sub_idx
 ON public.enterprise_modular_qa_seat_amendment_invoices(stripe_subscription_id);

CREATE OR REPLACE FUNCTION public.enterprise_qa_seat_amendment_invoice_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 v_request public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
 v_review public.enterprise_modular_qa_seat_change_reviews%ROWTYPE;
BEGIN
 IF TG_OP<>'INSERT' THEN
  RAISE EXCEPTION 'QA_SEAT_AMENDMENT_IMMUTABLE';
 END IF;
 SELECT * INTO v_request FROM public.enterprise_modular_qa_seat_change_requests
  WHERE request_id=NEW.request_id AND organization_id=NEW.organization_id
  FOR SHARE;
 IF NOT FOUND OR v_request.direction<>'increase' OR
    v_request.quote_id<>NEW.quote_id OR
    v_request.quote_revision<>NEW.quote_revision OR
    v_request.stripe_subscription_id<>NEW.stripe_subscription_id OR
    v_request.old_seats<>NEW.original_seats OR
    v_request.requested_seats<>NEW.requested_seats OR
    v_request.current_paid_through<>NEW.paid_through OR
    v_request.stripe_livemode<>false
 THEN RAISE EXCEPTION 'QA_SEAT_AMENDMENT_REQUEST_MISMATCH'; END IF;
 SELECT * INTO v_review FROM public.enterprise_modular_qa_seat_change_reviews
  WHERE request_id=NEW.request_id AND organization_id=NEW.organization_id
   AND review_kind='approve_for_qa_review' FOR SHARE;
 IF NOT FOUND OR NEW.invoice_paid_at<pg_catalog.date_trunc('second',v_review.reviewed_at) OR
    NEW.event_created_at<v_review.reviewed_at
 THEN RAISE EXCEPTION 'QA_SEAT_AMENDMENT_OWNER_APPROVAL_REQUIRED'; END IF;
 -- Every amendment payment must be backed by a one-shot founder
 -- reservation issued BEFORE the provider update (separate from QA review).
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_seat_test_execution_reservations x
  WHERE x.request_id=NEW.request_id AND x.organization_id=NEW.organization_id
   AND x.quote_id=NEW.quote_id AND x.quote_revision=NEW.quote_revision
   AND x.stripe_subscription_id=NEW.stripe_subscription_id
   AND x.original_annual_invoice_id=NEW.annual_invoice_id
   AND x.requested_seats=NEW.requested_seats
   AND x.stripe_livemode=false
   AND pg_catalog.date_trunc('second',x.reserved_at)<=NEW.invoice_paid_at
 ) THEN RAISE EXCEPTION 'QA_SEAT_AMENDMENT_EXECUTION_RESERVATION_REQUIRED'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quotes q
  WHERE q.id=NEW.quote_id AND q.organization_id=NEW.organization_id
   AND q.current_revision=NEW.quote_revision AND q.current_state='owner_approved'
 ) THEN RAISE EXCEPTION 'QA_SEAT_AMENDMENT_QUOTE_STALE'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_test_paid_terms t
  WHERE t.stripe_invoice_id=NEW.annual_invoice_id
    AND t.organization_id=NEW.organization_id
    AND t.quote_id=NEW.quote_id AND t.quote_revision=NEW.quote_revision
    AND t.stripe_subscription_id=NEW.stripe_subscription_id
    AND t.seat_count=NEW.original_seats
    AND t.paid_through>=NEW.paid_through
    AND t.stripe_livemode=false
    AND t.evidence_kind IN ('paid_test','renewal_paid_test')
 ) THEN RAISE EXCEPTION 'QA_SEAT_AMENDMENT_ANNUAL_PAID_TERM_REQUIRED'; END IF;
 IF NEW.paid_through<=clock_timestamp() THEN
  RAISE EXCEPTION 'QA_SEAT_AMENDMENT_PAID_TERM_EXPIRED';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_seat_amendment_invoice_guard()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS qa_seat_amendment_invoice_guard
 ON public.enterprise_modular_qa_seat_amendment_invoices;
CREATE TRIGGER qa_seat_amendment_invoice_guard
 BEFORE INSERT OR UPDATE OR DELETE
 ON public.enterprise_modular_qa_seat_amendment_invoices FOR EACH ROW
 EXECUTE FUNCTION public.enterprise_qa_seat_amendment_invoice_guard();

ALTER TABLE public.enterprise_modular_qa_seat_amendment_invoices
 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enterprise_modular_qa_seat_amendment_invoices
 FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.enterprise_modular_qa_seat_amendment_invoices TO service_role;
COMMIT;

-- Manual sandbox validation before enabling:
-- 1. Confirm this table's grants, RLS, triggers and composite FK.
-- 2. Two concurrent copies of one signed event insert exactly once.
-- 3. Duplicate invoice/event with different request is rejected.
-- 4. Tenant mismatch, old annual invoice, unreviewed request, expired term
--    and quote revision change are rejected independently by PostgreSQL.
-- 5. Existing subscription/entitlement tables must remain untouched.
