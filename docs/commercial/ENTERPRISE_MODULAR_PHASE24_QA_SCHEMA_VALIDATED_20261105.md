# Enterprise Modular — Phase 24: Supabase QA verified, not Live

**Date:** 5–6 November 2026, Mexico City time.
**Repository:** Garciloga/codezero · **PR:** #595 (DRAFT).
**QA target:** `garciloga-qa` (Supabase project `lfbviwinvgcydgcpfezp`).
**Production project:** `codezero` (Supabase project `kwfzhpapvpdatdfwhouf`), explicitly untouched.

## Evidence from live read-only schema preflight (QA)

- `docs/commercial/sql/ENTERPRISE_QA_SEAT_SCHEMA_PREFLIGHT_READ_ONLY_20261105.sql` executed against the *QA project only*.
- All 9 prerequisite tables existed with RLS; all required columns and the compound unique key `enterprise_modular_quotes(id,organization_id)` were present.
- Four new seat-change tables were initially absent. Initial application of the request SQL failed with a syntax error and made **no changes**. The SQL file was restored from a known-good version and its null checks / outstanding-request policy were applied without unsafe string substitution.
- Subsequently, these three additive migrations were successfully applied to QA ONLY, in order:
  1. `enterprise_qa_seat_request_review_20261105` — requests and founder reviews.
  2. `enterprise_qa_seat_test_execution_reservations_20261105` — unique, append-only provider execution reservation.
  3. `enterprise_qa_seat_amendment_invoices_20261105` — signed TEST invoice observation.
- PostgreSQL catalog verification after application found all four target tables and confirmed on **each**: `relrowsecurity=true`; `anon` cannot SELECT; `authenticated` cannot INSERT; `service_role` can INSERT; one custom trigger is present; FK and unique constraints exist.
- Six related SQL functions confirmed `SECURITY INVOKER` and `search_path=''`; `anon` and `authenticated` cannot EXECUTE, `service_role` can.
- Executed `docs/commercial/sql/ENTERPRISE_QA_SEAT_INVALID_INPUT_SMOKE_QA_ONLY_20261105.sql` in QA: three PostgreSQL RPCs rejected NULL input with their precise expected error codes (submit, founder decision, one-shot reservation). No valid actors, Stripe requests, customer rows or entitlements were involved.
- Supabase security advisor reports `rls_enabled_no_policy` INFO on these four tables, intentional for `service_role`-only access. The existing project has other pre-existing INFO and WARN findings; this does NOT certify the whole project's security.
- Verification used PostgreSQL catalog queries only; **no customer rows were read, and no synthetic payments or subscriptions were generated**.

## Development improvements

- In `lib/enterprise-qa-seat-test-execution-server.ts`, upgrades no longer incorrectly require the **initial offer's expiration date** to remain in the future after its annual period has been paid. The contract must still have a verified current approved revision, signed TEST annual paid term, active scoped Stripe TEST subscription, and fresh exact invoice preview.
- In `ENTERPRISE_QA_SEAT_CHANGE_REQUESTS_REVIEW_ONLY_20261105.sql`, invalid NULL RPC inputs fail explicitly and a previous approved / unresolved request cannot be bypassed merely by submitting a new request ID; a rejected request may be retried only as a new request.
- Existing execution remains separately gated OFF by default, including `GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_SCHEMA_VERIFIED`, `GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_WRITES`, max TEST cents and the actual TEST Stripe secret. **No flag was enabled** here.

## Still not certified

1. The SQL schema is installed on QA, but no real signed TEST invoice flow has been exercised. Execute authenticated multi-tenant QA against the actual provider using explicit owner approval, customer consent, synthetic accounts and Stripe test cards.
2. Verify request replay, denial, DB concurrency, pending payment and signed webhook retry with real QA fixtures; SQL catalog checks do not prove business correctness.
3. Confirm latest Vercel preview build by commit SHA and reconcile branch with newer `main` commits. GitHub Actions/E2E are currently optional for development, not evidence of production certification.
4. Continue work on real provider paid-term reconciliation after an upgrade, support future renewals or downgrades, fiscal invoicing/CFDI, production activation and protection of old contracts.

**Do not run these QA-only migrations in production, enable Live Stripe, or grant paid entitlements based on a QA paid invoice.** No production deployment or merge was completed in this phase.
