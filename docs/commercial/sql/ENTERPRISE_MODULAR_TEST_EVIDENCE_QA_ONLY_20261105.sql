-- GARClLOGA ENTERPRISE MODULAR TEST-ONLY. QA STAGING, NEVER PRODUCTION.
-- Saves a customer-authorized Checkout intent before Stripe is invoked.
-- No LIVE payments, contracts, discounts, entitlements or plan migrations.
CREATE TABLE IF NOT EXISTS public.enterprise_modular_test_checkout_intents (
 request_key uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>=1),
 created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 stripe_price_id text NOT NULL CHECK(stripe_price_id~'^price_[A-Za-z0-9]+$'),
 seat_count integer NOT NULL CHECK(seat_count BETWEEN 5 AND 100000),
 expected_total_cents bigint NOT NULL CHECK(expected_total_cents>0),
 currency text NOT NULL DEFAULT 'mxn' CHECK(currency='mxn'),
 checkout_session_id text UNIQUE CHECK(checkout_session_id IS NULL OR checkout_session_id~'^cs_test_[A-Za-z0-9]+$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 CHECK(expires_at>created_at),
 FOREIGN KEY (quote_id,organization_id) REFERENCES public.enterprise_modular_quotes(id,organization_id) ON DELETE RESTRICT,
 UNIQUE(checkout_session_id,organization_id,quote_id,quote_revision,stripe_price_id,seat_count,expected_total_cents)
);
CREATE INDEX IF NOT EXISTS enterprise_test_intents_quote_idx
 ON public.enterprise_modular_test_checkout_intents(organization_id,quote_id,quote_revision);
CREATE INDEX IF NOT EXISTS enterprise_test_intents_quote_org_fk_idx
 ON public.enterprise_modular_test_checkout_intents(quote_id,organization_id);
CREATE INDEX IF NOT EXISTS enterprise_test_intents_actor_idx
 ON public.enterprise_modular_test_checkout_intents(created_by);

-- Only session association may be filled after the Stripe API response.
CREATE OR REPLACE FUNCTION public.enterprise_test_intent_update_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $guard$
BEGIN
 IF row(OLD.request_key,OLD.organization_id,OLD.quote_id,OLD.quote_revision,
   OLD.created_by,OLD.stripe_price_id,OLD.seat_count,OLD.expected_total_cents,
   OLD.currency,OLD.created_at,OLD.expires_at)
 IS DISTINCT FROM
 row(NEW.request_key,NEW.organization_id,NEW.quote_id,NEW.quote_revision,
   NEW.created_by,NEW.stripe_price_id,NEW.seat_count,NEW.expected_total_cents,
   NEW.currency,NEW.created_at,NEW.expires_at)
 OR OLD.checkout_session_id IS NOT NULL
 OR NEW.checkout_session_id IS NULL THEN
  RAISE EXCEPTION 'TEST_CHECKOUT_INTENT_IMMUTABLE';
 END IF;
 RETURN NEW;
END $guard$;
REVOKE ALL ON FUNCTION public.enterprise_test_intent_update_guard() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS enterprise_test_intent_update_guard ON public.enterprise_modular_test_checkout_intents;
CREATE TRIGGER enterprise_test_intent_update_guard
 BEFORE UPDATE ON public.enterprise_modular_test_checkout_intents
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_test_intent_update_guard();

-- One immutable evidence row per Stripe event. FK binds both amount and
-- tenant to an actual persisted Checkout intent, not provider metadata alone.
CREATE TABLE IF NOT EXISTS public.enterprise_modular_test_payment_receipts (
 stripe_event_id text PRIMARY KEY CHECK(stripe_event_id~'^evt_[A-Za-z0-9]+$'),
 stripe_event_type text NOT NULL CHECK(stripe_event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded','invoice.paid','invoice.payment_failed','customer.subscription.updated','customer.subscription.deleted')),
 evidence_kind text NOT NULL CHECK(evidence_kind IN ('checkout_observed','paid_test','renewal_paid_test','payment_failed_test','cancellation_scheduled_test','cancellation_reversed_test','canceled_test')),
 organization_id uuid NOT NULL,
 quote_id uuid NOT NULL,
 quote_revision integer NOT NULL CHECK(quote_revision>=1),
 checkout_session_id text NOT NULL,
 stripe_price_id text NOT NULL,
 seat_count integer NOT NULL,
 expected_total_cents bigint NOT NULL,
 stripe_subscription_id text NOT NULL CHECK(stripe_subscription_id~'^sub_[A-Za-z0-9]+$'),
 stripe_invoice_id text CHECK(stripe_invoice_id IS NULL OR stripe_invoice_id~'^in_[A-Za-z0-9]+$'),
 currency text NOT NULL CHECK(currency='mxn'),
 stripe_livemode boolean NOT NULL DEFAULT false CHECK(stripe_livemode=false),
 stripe_event_created timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 CHECK((stripe_event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded') AND evidence_kind='checkout_observed' AND stripe_invoice_id IS NULL)
    OR (stripe_event_type='invoice.paid' AND evidence_kind IN ('paid_test','renewal_paid_test') AND stripe_invoice_id IS NOT NULL)
    OR (stripe_event_type='invoice.payment_failed' AND evidence_kind='payment_failed_test' AND stripe_invoice_id IS NOT NULL)
    OR (stripe_event_type='customer.subscription.updated' AND evidence_kind IN ('cancellation_scheduled_test','cancellation_reversed_test') AND stripe_invoice_id IS NULL)
    OR (stripe_event_type='customer.subscription.deleted' AND evidence_kind='canceled_test' AND stripe_invoice_id IS NULL)),
 FOREIGN KEY(checkout_session_id,organization_id,quote_id,quote_revision,stripe_price_id,seat_count,expected_total_cents)
  REFERENCES public.enterprise_modular_test_checkout_intents(checkout_session_id,organization_id,quote_id,quote_revision,stripe_price_id,seat_count,expected_total_cents) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS enterprise_test_payment_receipts_invoice_unique
 ON public.enterprise_modular_test_payment_receipts(stripe_invoice_id)
 WHERE stripe_invoice_id IS NOT NULL AND evidence_kind IN ('paid_test','renewal_paid_test');
CREATE INDEX IF NOT EXISTS enterprise_test_payment_receipts_tenant_idx
 ON public.enterprise_modular_test_payment_receipts(organization_id,quote_id,recorded_at DESC);
CREATE INDEX IF NOT EXISTS enterprise_test_payment_receipts_subscription_idx
 ON public.enterprise_modular_test_payment_receipts(stripe_subscription_id);
CREATE INDEX IF NOT EXISTS enterprise_test_payment_receipts_quote_fk_idx
 ON public.enterprise_modular_test_payment_receipts(checkout_session_id,organization_id,quote_id,quote_revision,stripe_price_id,seat_count,expected_total_cents);

-- Receipt history is append-only, and does not affect live entitlements.
CREATE OR REPLACE FUNCTION public.enterprise_test_receipt_no_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $immutable$
BEGIN
 RAISE EXCEPTION 'TEST_RECEIPT_APPEND_ONLY';
END $immutable$;
REVOKE ALL ON FUNCTION public.enterprise_test_receipt_no_mutation() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS enterprise_test_receipt_no_mutation ON public.enterprise_modular_test_payment_receipts;
CREATE TRIGGER enterprise_test_receipt_no_mutation BEFORE UPDATE OR DELETE
 ON public.enterprise_modular_test_payment_receipts FOR EACH ROW
 EXECUTE FUNCTION public.enterprise_test_receipt_no_mutation();

ALTER TABLE public.enterprise_modular_test_checkout_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_modular_test_payment_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enterprise_modular_test_checkout_intents FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.enterprise_modular_test_payment_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.enterprise_modular_test_checkout_intents TO service_role;
GRANT SELECT,INSERT ON public.enterprise_modular_test_payment_receipts TO service_role;
