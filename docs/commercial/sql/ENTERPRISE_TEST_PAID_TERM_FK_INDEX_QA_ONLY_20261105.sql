-- QA ONLY, no production changes.\nCREATE INDEX IF NOT EXISTS enterprise_test_paid_terms_intent_fk_idx
 ON public.enterprise_modular_test_paid_terms(
  checkout_session_id,organization_id,quote_id,quote_revision,
  stripe_price_id,seat_count,annual_pretax_cents);
