-- QA ONLY: cover composite tenant quote FK used by Stripe TEST intents.
CREATE INDEX IF NOT EXISTS enterprise_test_intents_quote_org_fk_idx
 ON public.enterprise_modular_test_checkout_intents(quote_id,organization_id);