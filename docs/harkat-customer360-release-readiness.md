# Harkat Customer 360 — manual release and acceptance gates

This runbook belongs to PR #658 and does not authorize deployment, payments, client communications, or enabling Nara.

## Scope and safety

- Deploy to staging first, then apply production database migrations in order before any release promotion or merge.
- QA transactional certification: `tests/sql/harkat-customer360-qa-tenant-isolation.sql` checks two actual organization boundaries by creating temporary CRM accounts and rolling back **all** fixture records. Do not execute this script against production without separate approval.
- GitHub Actions and E2E suites are **not mandatory deployment gates**. A green compilation proves build readiness, not every tenant, Stripe, or customer-facing workflow.
- No payroll module is included. No paid services, direct contact, social publishing, automatic Stripe updates, or marketing switches are enabled by this PR.

## Migrations (apply in timestamp order)

1. `20261110172000_harkat_customer360_timeoff_onboarding.sql`
2. `20261110172100_harkat_customer360_timeoff_upgrade_mapping.sql`
3. `20261110172500_harkat_customer360_support_metrics_prerequisites.sql`
4. `20261110173000_harkat_customer360_support_links.sql`
5. `20261110173100_harkat_customer360_support_recheck.sql`
6. `20261110174000_harkat_customer360_quarterly_pulse.sql`
7. `20261110175000_harkat_customer360_nara_cs_drafts.sql`
8. `20261110180000_harkat_customer360_course_attendance_usage.sql`
9. `20261110180500_harkat_customer360_stripe_evidence_prerequisites.sql`
10. `20261110181000_harkat_customer360_payment_reconciliation.sql`
11. `20261110182000_harkat_customer360_nara_autodrafts.sql`
12. `20261110183000_harkat_customer360_nara_monitor_receipts.sql`
13. `20261110184000_harkat_customer360_payment_allocation_guard.sql`
14. `20261110185000_harkat_customer360_schema_readiness.sql`
15. `20261110190000_harkat_customer360_schema_stripe_prereq_check.sql`
16. `20261110191000_harkat_customer360_schema_support_prereq_check.sql`

All migration files above are under `supabase/migrations/`. On each environment, verify every migration appears exactly once in its migration ledger. Do not apply them twice by hand after the deployment tool succeeds.

## Support ticket compatibility

Production lacked `support_tickets.first_response_at` and
`support_tickets.reopened_count`, both used in Customer 360 support
summaries. The `20261110172500` migration adds them **before** the
support reader, without changing any ticket status or owner. The live
production preflight observed zero historical tickets; if that changes,
review historical metric interpretation before rollout. The final
`20261110191000` readiness migration requires both fields and
extends the control set to **24/24**.

## Optional Stripe evidence prerequisites

Production did not have `stripe_invoice_finance_snapshots`,
`stripe_invoice_charge_links`, or `stripe_refund_charge_links`. The new
`20261110180500` migration creates those **private, empty, RLS-protected** structures
before the reconciliation reader. It does not infer paid amounts, copy payments,
enable collection, trigger webhooks, refund anyone, or grant user entitlements.

If they are empty in production, the reconciliation must report *missing finance snapshot*
when a real enterprise Live receipt exists, not **verified**. The `20261110190000`
migration extends the schema readiness preflight from 19 through 22 to **24** checks to include
their private permissions; never mark Stripe financial outcomes as certified merely
because the prerequisites exist.

## Security checks after migration

First call `crm_customer360_schema_readiness()` through the server-only service account. It must return `schema_ready=true`, `checks_passed=24`, `checks_total=24` and `unmet=[]`. **Do not expose this RPC to anon/authenticated.** The private owner panel `/admin/direccion/customer-success-monitor` displays the result. If it cannot query the RPC or its run-history table, it must show an error/unknown status, never "ready".

A successful readiness result proves **schema, RLS and RPC grants only**. It never certifies tenant sessions, actual Stripe payment/refunds, a real Nara cron invocation, or fulfilled customer-success outcomes. Follow the functional smoke checks below separately.


- `crm_customer_success_drafts`, `crm_customer_success_monitor_runs`, `crm_customer_pulse_responses`, and `crm_customer_support_links` have RLS enabled. Neither `authenticated` nor `anon` receives direct table permissions.
- Owner-only web routes must require a real server session, no impersonated support session, and `role='owner'`. Customer feedback submission separately requires active membership in the organization selected.
- Server-side Customer Success evaluation requires **exact CRM account ID, won stage, matching organization ID and active organization**. A mismatch fails closed before obtaining private metrics.
- A zero-result QA fixture is not evidence of customers using the platform. Survey CSAT/NPS cannot display individual scores or aggregates based on fewer than three responses.

## QA lifecycle integration evidence (reversible)

Run `tests/sql/harkat-customer360-qa-customer-lifecycle.sql` **only in QA** with a service-only database connection. It exercises two independent customer organizations, a third prospect that is not won, four onboarding milestones (7/30/60/90), manual and Nara internal suggestions, a monthly duplicate replay, archived suggestion non-recreation, a simulated monitor receipt, and a completed-shard replay rejection. It intentionally raises `QA_C360_FULL_FLOW_ROLLBACK` inside a handled subtransaction so **no new accounts, tasks, drafts, or receipts persist**.

After the fixture, verify `crm_accounts` contains no `QA C360 lifecycle %` names and there are no `QA onboarding %` tasks or synthetic monitor receipts. A QA-owned `READY` staging build plus this SQL acceptance suite certifies **code paths and database integrity**, not any actual customer login or real external cron execution. The pure-policy regression suite `tests/harkat-customer360-customer-lifecycle.test.mjs` also runs during Vercel prebuild.

## Functional smoke checks

1. Find an authentic won CRM account linked to its organization; otherwise show "not yet certified with real customers" and stop customer-specific validation.
2. Verify adoption per instrumented module, support tickets linked to the exact organization, CSAT/NPS privacy threshold, contract and seats, and Stripe Live evidence separately.
3. Verify no data appears from another organization (prefer separate real sessions for each role). Check the manual onboarding tasks and owner-only Nara drafts with dedupe.
4. In `/admin/direccion/customer-success-monitor`, inspect the run history and the readiness gate, then intentionally invoke `?diagnostico=1`. Confirm preview creates **no** drafts, run receipts, emails, charges or automated actions.
5. Do not call a cron `READY` based solely on a staging build. The first authenticated daily run must produce a bounded, successful persisted monitor receipt with customer records actually scanned.

## Nara monitor activation is a separate decision

The cron is configured in `vercel.json` at `45 13 * * *` (07:45 Mexico City at UTC−6). It returns 404 unless `GARCILOGA_NARA_CS_AUTOPILOT_ENABLED=1` **and** `GARCILOGA_NARA_CS_INTERNAL_DRAFTS_ENABLED=1` and operations are enabled. The route additionally requires `CRON_SECRET` and an authorized `GARCILOGA_NARA_OWNER_ID`.

With those flags, the monitor may save **at most two internal drafts for each of six accounts per day**. It does not email, publish, charge, create customer tasks or touch Stripe.

## Recovery

If the monitor misbehaves, first disable the two flags and preserve the run receipts for forensic review. Do not drop or rewrite immutable payment or leave ledgers. Database schema rollbacks and customer data corrections require a separate, backed-up, approved plan.

## Remaining certification gaps

- QA currently has no won CRM account linked to an organization. The cross-tenant test uses temporary fixtures and explicitly rolls them back.
- Synthetic Live-shaped invoice, charge and refund scenarios passed in QA inside rollback-only SQL fixtures (`tests/sql/harkat-customer360-qa-payment-scenarios.sql`). They prove calculation and tenant isolation only; **no real Stripe charge, Live payment or refund has been certified**.
- Real Stripe paid/refunded invoices and entitlement reconciliation remain unverified in QA.
- A true authenticated monitor run with at least one linked won account is outstanding.
- Independent sessions from different enterprises and roles remain to be checked. These are not automatic deployment blockers, but they **must not** be presented as certified.
