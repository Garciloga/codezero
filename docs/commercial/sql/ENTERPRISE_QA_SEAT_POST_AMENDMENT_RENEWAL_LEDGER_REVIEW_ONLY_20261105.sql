-- REVIEW ONLY. Do not apply to production or enable writes until a
-- separate Stripe TEST invoice.paid signed webhook and sandbox data exist.
-- Future annual cycles AFTER a paid QA seat upgrade cannot be stored in the
-- original Checkout-paid-term ledger: the original Checkout FK includes
-- the initial immutable seat count and initial annual subtotal.
-- This proposed table preserves initial proof and has NO entitlement writes.
BEGIN;

CREATE TABLE IF NOT EXISTS public.enterprise_modular_qa_post_amendment_renewals (
 stripe_event_id text PRIMARY KEY CHECK(stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
 stripe_invoice_id text NOT NULL UNIQUE CHECK(stripe_invoice_id ~ '^in_[A-Za-z0-9]+$'),
 amendment_request_id uuid NOT NULL REFERENCES
  public.enterprise_modular_qa_seat_amendment_invoices(request_id) ON DELETE RESTRICT,
 amendment_invoice_id text NOT NULL REFERENCES
  public.enterprise_modular_qa_seat_amendment_invoices(stripe_invoice_id) ON DELETE RESTRICT,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>=1),
 stripe_subscription_id text NOT NULL CHECK(stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
 original_annual_invoice_id text NOT NULL CHECK(original_annual_invoice_id ~ '^in_[A-Za-z0-9]+$'),
 stripe_price_id text NOT NULL CHECK(stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
 seat_count integer NOT NULL CHECK(seat_count BETWEEN 6 AND 100000),
 annual_unit_cents bigint NOT NULL CHECK(annual_unit_cents>0),
 period_start timestamptz NOT NULL,
 paid_through timestamptz NOT NULL,
 invoice_paid_at timestamptz NOT NULL,
 event_created_at timestamptz NOT NULL,
 subtotal_cents bigint NOT NULL CHECK(subtotal_cents>0),
 tax_cents bigint NOT NULL CHECK(tax_cents>=0),
 total_cents bigint NOT NULL CHECK(total_cents>0),
 amount_paid_cents bigint NOT NULL CHECK(amount_paid_cents>0),
 currency text NOT NULL DEFAULT 'mxn' CHECK(currency='mxn'),
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 evidence_kind text NOT NULL DEFAULT 'renewal_after_amendment_paid_test'
   CHECK(evidence_kind='renewal_after_amendment_paid_test'),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(quote_id,organization_id)
  REFERENCES public.enterprise_modular_quotes(id,organization_id)
  ON DELETE RESTRICT,
 CHECK(stripe_invoice_id<>amendment_invoice_id),
 CHECK(stripe_invoice_id<>original_annual_invoice_id),
 CHECK(period_start<paid_through),
 CHECK(period_start<=invoice_paid_at),
 CHECK(invoice_paid_at<=event_created_at),
 UNIQUE(stripe_subscription_id,paid_through),
 CHECK(subtotal_cents=annual_unit_cents*seat_count),
 CHECK(total_cents=subtotal_cents+tax_cents),
 CHECK(total_cents=amount_paid_cents)
);
CREATE INDEX IF NOT EXISTS enterprise_qa_post_amendment_renewal_org
 ON public.enterprise_modular_qa_post_amendment_renewals
 (organization_id,quote_id,paid_through DESC);
CREATE INDEX IF NOT EXISTS enterprise_qa_post_amendment_renewal_sub
 ON public.enterprise_modular_qa_post_amendment_renewals
 (stripe_subscription_id,paid_through DESC);

CREATE OR REPLACE FUNCTION public.enterprise_qa_post_amendment_renewal_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 a public.enterprise_modular_qa_seat_amendment_invoices%ROWTYPE;
 r public.enterprise_modular_qa_seat_change_requests%ROWTYPE;
BEGIN
 IF TG_OP<>'INSERT' THEN
  RAISE EXCEPTION 'QA_POST_AMENDMENT_RENEWAL_APPEND_ONLY';
 END IF;
 SELECT * INTO a FROM public.enterprise_modular_qa_seat_amendment_invoices
 WHERE request_id=NEW.amendment_request_id
 AND stripe_invoice_id=NEW.amendment_invoice_id FOR SHARE;
 IF NOT FOUND OR a.organization_id<>NEW.organization_id OR
    a.quote_id<>NEW.quote_id OR a.quote_revision<>NEW.quote_revision OR
    a.stripe_subscription_id<>NEW.stripe_subscription_id OR
    a.original_seats>=a.requested_seats OR
    a.requested_seats<>NEW.seat_count OR
    a.annual_invoice_id<>NEW.original_annual_invoice_id OR
    a.stripe_livemode<>false OR
    NEW.invoice_paid_at<=a.invoice_paid_at OR
    NEW.event_created_at<=a.invoice_paid_at OR
    NEW.period_start<a.paid_through OR
    NEW.paid_through<=a.paid_through
 THEN RAISE EXCEPTION 'QA_POST_AMENDMENT_RENEWAL_ORIGIN_MISMATCH'; END IF;
 SELECT * INTO r FROM public.enterprise_modular_qa_seat_change_requests
 WHERE request_id=NEW.amendment_request_id
  AND organization_id=NEW.organization_id
  AND quote_id=NEW.quote_id FOR SHARE;
 IF NOT FOUND OR r.direction<>'increase' OR
    r.stripe_subscription_id<>NEW.stripe_subscription_id OR
    r.stripe_price_id<>NEW.stripe_price_id OR
    r.quote_revision<>NEW.quote_revision OR
    r.requested_seats<>NEW.seat_count
 THEN RAISE EXCEPTION 'QA_POST_AMENDMENT_RENEWAL_REQUEST_MISMATCH'; END IF;
 -- Serialize independent webhook deliveries for this subscription, not
 -- just repeated event IDs, to block overlapping different paid invoices.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(NEW.stripe_subscription_id,0));
 IF EXISTS (
  SELECT 1 FROM public.enterprise_modular_qa_post_amendment_renewals prev
  WHERE prev.stripe_subscription_id=NEW.stripe_subscription_id
    AND prev.organization_id=NEW.organization_id
    AND (prev.paid_through>NEW.period_start OR
      prev.paid_through>=NEW.paid_through)
 ) THEN RAISE EXCEPTION 'QA_POST_AMENDMENT_RENEWAL_PERIOD_REPLAY'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enterprise_qa_post_amendment_renewal_guard()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS enterprise_qa_post_amendment_renewal_guard
 ON public.enterprise_modular_qa_post_amendment_renewals;
CREATE TRIGGER enterprise_qa_post_amendment_renewal_guard
 BEFORE INSERT OR UPDATE OR DELETE
 ON public.enterprise_modular_qa_post_amendment_renewals FOR EACH ROW
 EXECUTE FUNCTION public.enterprise_qa_post_amendment_renewal_guard();

ALTER TABLE public.enterprise_modular_qa_post_amendment_renewals
 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enterprise_modular_qa_post_amendment_renewals
 FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.enterprise_modular_qa_post_amendment_renewals
 TO service_role;
COMMIT;

-- BEFORE APPLYING IN ISOLATED QA:
-- Confirm Stripe TEST API invoice metadata snapshot, period window and
-- invoice.paid signing secret, then implement a dedicated verified server
-- writer. Run concurrent duplicate invoice/replay and tenant violation tests.
-- No customer entitlements, Live billing, refunds or fiscal invoices here.
