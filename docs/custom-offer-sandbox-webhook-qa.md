# QA: signed custom commercial offer webhook
The test receiver is deployed exclusively to garciloga-qa (lfbviwinvgcydgcpfezp).
Its current Stripe Sandbox destination is we_1Ul3Ar2M1CexOW4yBrHt8a3e (disabled until configured).
URL: https://lfbviwinvgcydgcpfezp.supabase.co/functions/v1/custom-offer-sandbox-webhook
Event: invoice.paid. Existing live and Talent destinations were not modified.

## Configure securely in the QA project
Use the Supabase dashboard Edge Function Secrets (never paste credentials into chat, SQL, Git, logs or fixture files):
- STRIPE_CUSTOM_OFFER_SANDBOX_SECRET_KEY: sandbox sk_test_ key only, from Stripe's API keys page.
- STRIPE_CUSTOM_OFFER_SANDBOX_WEBHOOK_SECRET: signing secret for the specific test destination above, whsec_.
- STRIPE_CUSTOM_OFFER_SANDBOX_ENABLED: 1 only once both secrets are present and correct.
Then enable this specific sandbox destination. Do not enable or modify production checkout from this configuration.
The receiver fails closed if the QA project URL, test-mode key, signing secret or explicit gate is missing. It verifies the raw event signature and independently retrieves Stripe event, invoice, checkout, subscription, price, payment allocation, payment intent and charge.

## Binding and fixtures
Use a disposable QA account and a new pre-reserved tenant only. The offer company name must start with "[QA CUSTOM OFFER] ", current certificate version must equal "qa-sandbox-webhook-v1", and its QA checkout must be attached to its persisted order before payment. Register QA-only release mappings using verified QA evidence, not production releases. Create sandbox price and session with the canonical commercial metadata, offer-bound price metadata, test product prod_VZtAAM0mPsUGVp, recurring quantity, exclusive tax and automatic tax. Never retroactively bind direct sandbox checkout sessions with unrelated synthetic IDs to a QA tenant.
The receiver intentionally does not send real CRM or welcome messages. Test those separately using a QA outbox.
Run scripts/custom-offer-50-seat-bundle-qa.sql only in QA to reproduce the rollback regression (synthetic proof, monthly and annual, 50 seats, exact module isolation).
Before production release, demonstrate a signed event fulfilling an actual prebound QA order, verify exact entitlement readback and limits, exercise lifecycle and negative cases, verify fiscal setup and independently authorize the intended production releases. Do not treat the rollback fixture or a payment link alone as signed end-to-end certification.
