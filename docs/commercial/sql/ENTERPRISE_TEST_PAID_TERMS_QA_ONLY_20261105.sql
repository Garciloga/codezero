-- Enterprise Modular Phase 17B: Stripe TEST paid annual term evidence only.
-- QA ONLY. This is not an organization contract or an entitlement source.
-- Never deploy to production or use with Stripe Live.
CREATE TABLE IF NOT EXISTS public.enterprise_modular_test_paid_terms (
 stripe_event_id text PRIMARY KEY
  REFERENCES public.enterprise_modular_test_payment_receipts(stripe_event_id) ON DELETE RESTRICT,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>=1),
 checkout_session_id text NOT NULL,
 stripe_subscription_id text NOT NULL CHECK(stripe_subscription_id~'^sub_[A-Za-z0-9]+$'),
 stripe_invoice_id text NOT NULL UNIQUE CHECK(stripe_invoice_id~'^in_[A-Za-z0-9]+$'),
 evidence_kind text NOT NULL CHECK(evidence_kind IN ('paid_test','renewal_paid_test')),
 stripe_price_id text NOT NULL,
 seat_count integer NOT NULL CHECK(seat_count BETWEEN 5 AND 100000),
 annual_pretax_cents bigint NOT NULL CHECK(annual_pretax_cents>0),
 verified_tax_cents bigint NOT NULL CHECK(verified_tax_cents>=0),
 verified_total_cents bigint NOT NULL CHECK(verified_total_cents>0),
 paid_through timestamptz NOT NULL,
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 CHECK(verified_total_cents=annual_pretax_cents+verified_tax_cents),
 FOREIGN KEY(
  checkout_session_id,organization_id,quote_id,quote_revision,
  stripe_price_id,seat_count,annual_pretax_cents)
 REFERENCES public.enterprise_modular_test_checkout_intents(
  checkout_session_id,organization_id,quote_id,quote_revision,
  stripe_price_id,seat_count,expected_total_cents) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS enterprise_test_paid_terms_intent_fk_idx
 ON public.enterprise_modular_test_paid_terms(
  checkout_session_id,organization_id,quote_id,quote_revision,
  stripe_price_id,seat_count,annual_pretax_cents);
CREATE INDEX IF NOT EXISTS enterprise_test_paid_terms_tenant_idx
 ON public.enterprise_modular_test_paid_terms(organization_id,quote_id,recorded_at DESC);
CREATE INDEX IF NOT EXISTS enterprise_test_paid_terms_subscription_idx
 ON public.enterprise_modular_test_paid_terms(stripe_subscription_id);

-- The signed-event receipt, immutable quote revision, tenant, subscription,
-- invoice, Price, seat count and pretax quote must match EXACTLY.
CREATE OR REPLACE FUNCTION public.enterprise_test_paid_term_guards()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
 IF TG_OP<>'INSERT' THEN
  RAISE EXCEPTION 'TEST_PAID_TERM_APPEND_ONLY';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_test_payment_receipts r
  WHERE r.stripe_event_id=NEW.stripe_event_id
   AND r.stripe_event_type='invoice.paid'
   AND r.evidence_kind=NEW.evidence_kind
   AND r.organization_id=NEW.organization_id AND r.quote_id=NEW.quote_id
   AND r.quote_revision=NEW.quote_revision
   AND r.checkout_session_id=NEW.checkout_session_id
   AND r.stripe_subscription_id=NEW.stripe_subscription_id
   AND r.stripe_invoice_id=NEW.stripe_invoice_id
   AND r.stripe_price_id=NEW.stripe_price_id
   AND r.seat_count=NEW.seat_count
   AND r.expected_total_cents=NEW.annual_pretax_cents
   AND r.stripe_livemode=false
 ) THEN
  RAISE EXCEPTION 'TEST_PAID_TERM_EVENT_MISMATCH';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.enterprise_modular_quote_revisions q
  WHERE q.quote_id=NEW.quote_id
   AND q.organization_id=NEW.organization_id
   AND q.revision=NEW.quote_revision
   AND q.state='owner_approved' AND q.event_kind='approve'
 ) THEN
  RAISE EXCEPTION 'TEST_PAID_TERM_QUOTE_NOT_APPROVED';
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.enterprise_test_paid_term_guards()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS enterprise_test_paid_term_guards
 ON public.enterprise_modular_test_paid_terms;
CREATE TRIGGER enterprise_test_paid_term_guards
 BEFORE INSERT OR UPDATE OR DELETE
 ON public.enterprise_modular_test_paid_terms FOR EACH ROW
 EXECUTE FUNCTION public.enterprise_test_paid_term_guards();

ALTER TABLE public.enterprise_modular_test_paid_terms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enterprise_modular_test_paid_terms FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.enterprise_modular_test_paid_terms TO service_role;
