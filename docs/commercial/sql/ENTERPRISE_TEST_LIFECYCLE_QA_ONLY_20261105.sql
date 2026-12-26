-- QA ONLY: replace TEST evidence shape with renewal/cancel observations.
-- This is an observational ledger. It never grants/revokes entitlements.
ALTER TABLE public.enterprise_modular_test_payment_receipts
 DROP CONSTRAINT enterprise_modular_test_payment_receipt_stripe_event_type_check,
 DROP CONSTRAINT enterprise_modular_test_payment_receipts_evidence_kind_check,
 DROP CONSTRAINT enterprise_modular_test_payment_receipts_check;

ALTER TABLE public.enterprise_modular_test_payment_receipts
 ADD CONSTRAINT enterprise_modular_test_payment_receipt_stripe_event_type_check
 CHECK(stripe_event_type IN (
  'checkout.session.completed','checkout.session.async_payment_succeeded',
  'invoice.paid','invoice.payment_failed',
  'customer.subscription.updated','customer.subscription.deleted')),
 ADD CONSTRAINT enterprise_modular_test_payment_receipts_evidence_kind_check
 CHECK(evidence_kind IN (
  'checkout_observed','paid_test','renewal_paid_test','payment_failed_test',
  'cancellation_scheduled_test','cancellation_reversed_test','canceled_test')),
 ADD CONSTRAINT enterprise_modular_test_payment_receipts_check
 CHECK(
  (stripe_event_type IN ('checkout.session.completed','checkout.session.async_payment_succeeded')
    AND evidence_kind='checkout_observed' AND stripe_invoice_id IS NULL)
  OR (stripe_event_type='invoice.paid' AND
    evidence_kind IN ('paid_test','renewal_paid_test') AND stripe_invoice_id IS NOT NULL)
  OR (stripe_event_type='invoice.payment_failed' AND
    evidence_kind='payment_failed_test' AND stripe_invoice_id IS NOT NULL)
  OR (stripe_event_type='customer.subscription.updated' AND
    evidence_kind IN ('cancellation_scheduled_test','cancellation_reversed_test') AND stripe_invoice_id IS NULL)
  OR (stripe_event_type='customer.subscription.deleted' AND
    evidence_kind='canceled_test' AND stripe_invoice_id IS NULL));

-- Failed dunning attempts may occur multiple times for one invoice: retain
-- each unique Stripe event, rather than suppress later attempts.
-- A paid invoice is still unique regardless of the paid/renewal event label.
DROP INDEX IF EXISTS public.enterprise_test_payment_receipts_invoice_unique;
CREATE UNIQUE INDEX enterprise_test_payment_receipts_invoice_unique
 ON public.enterprise_modular_test_payment_receipts(stripe_invoice_id)
 WHERE stripe_invoice_id IS NOT NULL
   AND evidence_kind IN ('paid_test','renewal_paid_test');
