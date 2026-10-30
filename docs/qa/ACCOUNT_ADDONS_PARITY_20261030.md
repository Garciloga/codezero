# QA reconciliation: add-on entitlements (2026-10-30)

## Scope and provenance

Production Supabase project: `kwfzhpapvpdatdfwhouf`.
QA Supabase project: `lfbviwinvgcydgcpfezp`.
Public table `account_addons` was present in production but absent in QA. This QA-only SQL adds it to support deterministic test cases for the `Mis oportunidades` paid add-on. **Never promote the QA SQL under `supabase/migrations/` or rerun it against production.**

- Reconciled production column types, defaults, foreign keys to `addons` and `profiles`, six-status check, unique subscription item, composite primary key, and indexes.
- Enabled RLS. The `authenticated` role gets **SELECT only** on its own rows, subject to a **restrictive** active/unarchived-profile guard; `anon` has no access; `service_role` may write.
- QA does not have production's `account_security.account_not_archived`, `account_security.support_can_write`, or `owner_support_sessions`. The QA guard is intentionally narrower and does **not** certify support impersonation/session behavior.
- The `addons` catalog has `opportunities` set to `coming_soon` in QA, but `active` in production. That catalog setting is **not changed** by this reconciliation. Check QA feature flags separately.
- PostgreSQL production RLS inspection confirmed the general account/support guard policies are already **RESTRICTIVE**, not permissive. Earlier speculation about a cross-user leak due to policy OR composition was incorrect and was corrected before applying any production permissions change.

## Execution evidence

- Supabase QA migration: `qa_account_addons_parity_20261030` — **success**.
- SQL: `supabase/qa/tests/account-addons-two-user-rls.sql` — `PASS_QA_ADDON_OWNER_RLS_CROSS_USER_DENIAL_AND_SERVICE_WRITE_ROLLBACK`.
- User B cannot read A's record; user A can read its own; direct INSERT from authenticated is denied; service_role can update; owner can read the new state. All synthetic rows rolled back, zero persisted.
- Readback: one RESTRICTIVE guard, `authenticated` SELECT=yes INSERT=no, `anon` SELECT=no, six original constraints, zero test rows. Production schema and records unchanged.

## What remains

Real Stripe Test checkout and signed webhook, two simultaneous webhook deliveries, QA support-session parity, feature flags/catalog state, and eventual audited reconciliation of remaining production/QA tables. Do not mark full E2E acceptance from this DB-only result.
