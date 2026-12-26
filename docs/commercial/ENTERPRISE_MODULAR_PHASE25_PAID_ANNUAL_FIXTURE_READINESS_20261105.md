# Enterprise Modular — Phase 25: Stripe TEST paid annual fixture readiness

**Date:** 2026-11-05 evening (America/Mexico_City).
**PR:** [#595](https://github.com/Garciloga/codezero/pull/595), draft.
**Stripe TEST account:** `acct_1UNXye2M1CexOW4y` TEST ONLY. No live-mode operations.
**Supabase QA:** `garciloga-qa` (isolated project `lfbviwinvgcydgcpfezp`). Production project never modified.

## Actual read-only findings

The authorized Stripe connector was used exclusively for **GET** access in test mode:

- 3 Stripe TEST subscriptions in total, **zero eligible Enterprise Modular annual subscriptions**. The three subscriptions have monthly prices.
- There is **one active MXN annual TEST recurring price** in the product catalog, 96,000 MXN cents (MXN 960.00 per yearly unit). An annual price does not establish a paid annual subscription or license rights.
- A PostgreSQL count query on `garciloga-qa` found **0 signed paid annual-term ledger rows** in `enterprise_modular_test_paid_terms`, 0 QA seat change requests, 0 QA owner reviews, 0 TEST execution reservations and 0 amendment invoices.
- Therefore an actual end-to-end TEST seat increase cannot yet be certified: there is no correctly scoped paid annual subscription with a valid customer/quote, provider invoice, and signed ledger evidence.

No subscriptions, Stripe prices, invoices, customers, seats, feature flags, or entitlements were created or modified.

## Changes made in the PR

- `lib/enterprise-qa-seat-proration-policy.ts`: a second-specific proration calculated at execution time may be **less than** the amount originally consented. It can never be greater than the approved maximum or the independently configured QA maximum. All amounts must be positive safe integers, currency MXN, and `livemode=false`.
- `lib/enterprise-qa-seat-test-execution-server.ts`: a fresh Stripe preview is checked against the **approved upper limit**, and the DB reservation stores the **actual fresh price**. Recovering an already reserved operation never issues another Stripe API mutation.
- `docs/commercial/sql/ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql` was updated to enforce `0 < fresh_amount <= consented_maximum`. Its production schema remains unchanged.
- Additive QA-only function patch `docs/commercial/sql/ENTERPRISE_QA_SEAT_APPROVED_MAX_PRORATION_PATCH_QA_ONLY_20261105.sql` was **applied successfully in Supabase QA** as migration `enterprise_qa_seat_test_proration_ceiling_20261105`. Catalog inspection confirmed new maximum comparison is present, missing maximum is rejected, function is SECURITY INVOKER, and anon/authenticated have no EXECUTE privileges.
- `lib/enterprise-qa-seat-readiness-policy.ts` and `lib/enterprise-qa-seat-diagnostics-server.ts` add a **read-only founder-only QA diagnostic**: compares the test Stripe subscription inventory against the append-only paid annual term ledger and current active annual MXN prices, matching company, quote revision, subscription, price, quantity and period. A price alone never establishes readiness. Truncated inventory is reported explicitly instead of certifying success.
- `app/admin/direccion/cotizaciones/page.tsx` includes a new "Laboratorio QA · Preparación de ampliación anual" diagnostic. It only appears when the founder review is enabled in an isolated sandbox and the additional **OFF by default** flag `GARCILOGA_ENTERPRISE_QA_SEAT_READINESS_REPORT=1` is explicitly set. The diagnostic has no write controls.
- `tests/enterprise-modular-qa-seat-proration-ceiling.test.mjs` and `tests/enterprise-modular-qa-seat-fixture-readiness.test.mjs` were added to `scripts/enterprise-modular-offline-check.mjs`.

## What is still needed before a real QA end-to-end flow

1. Create a **synthetic** company and quote in an isolated QA project using existing authorized founder and customer test identities, not actual customer accounts.
2. Complete a Stripe Checkout annual subscription in TEST with an active yearly price, a signed `invoice.paid` webhook, and an immutable `enterprise_modular_test_paid_terms` row linked to the same organization, approved quote revision, TEST session, subscription and price. Do not bypass authentication or fabricate paid-term rows.
3. With separate customer consent and founder review, request a seat increase. Verify fresh Stripe proration no greater than original consented maximum, one-shot reservation, immutable receipt and idempotent signed webhook.
4. Validate negative cases (unpaid/SCA, duplicated delivery, cross-tenant mismatch, changed price, expired term, updated quote, failed payment); inspect entitlements for **zero** unintended grants.
5. Reconcile PR #595 with the much newer `main` safely. GitHub Actions/E2E are not an automatic deployment block, but neither QA schema nor a Vercel READY signal certifies payments, tenant isolation, or legal contracts.
6. Production Stripe Live, fiscal treatment/CFDI, legacy contracts, seat downgrades and annual renewals remain separate pending work. They require explicit owner authorization.

**No TEST charge, no Live charge, no subscriptions created, no feature flags enabled, no merge, and no production deployment in this phase.**
