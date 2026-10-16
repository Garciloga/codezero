# Garciloga · Enterprise QA integration (2026-10-16)

## Scope and identity
- **Source:** `qa/enterprise-integrated-20261016`, branched from `gpt-work/launch-cycles-21-25-invite-accept-20261015`.
- **Application:** Vercel project `codezero`, Preview target only; no production domain or alias is reassigned.
- **Database:** isolated Supabase project `garciloga-qa` (ref `lfbviwinvgcydgcpfezp`).
- **Deployment policy:** Git autodeploy disabled for this QA branch; a reviewed manual preview is required.
- **Data:** synthetic accounts and company records only; QA SQL smoke transactions roll back.
- **Browser security:** existing Vercel SSO remains enabled; never turn it off for QA.

## Configured Preview variables (exact branch scope)
`CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_SANDBOX_PROJECT_REF`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and explicit disabled production feature flags. The server key is stored only in Vercel encrypted variables (copied from an existing QA-scoped configuration), never in Git.

The `scripts/enterprise-qa-guard.mjs` preflight blocks non-preview builds, wrong project, wrong publishable key, missing server key, public secrets, production feature flags, and any active Stripe/email/OpenAI secret. Build command runs this guard before Next.js. `node --test tests/enterprise-qa-guard.test.mjs` tests the boundaries with fixtures.

## Payments, notifications, and E2E gates
**Disabled pending independent test setup:** `STRIPE_SECRET_KEY` (Live and Test), `STRIPE_WEBHOOK_SECRET`, `STRIPE_TEST_*`, `RESEND_API_KEY`, and `OPENAI_API_KEY`. This is intentional. Do not inherit a Live Stripe configuration into this branch. Stripe Test currently has no webhook endpoint. Resend currently has no verified sender domain.

**Still required before an E2E PASS claim:**
1. One manual Vercel preview build from the exact QA branch SHA with protected access and captured build results.
2. Set `NEXT_PUBLIC_APP_URL` to the actual preview origin after deployment, never guess it; recheck guard.
3. Execute real browser/HTTP tests with QA session cookies, two tenants and role-scoped access, including regression and accessibility.
4. Configure Stripe **Test-only** credentials and webhook signing in a separately reviewed change, with endpoint events and idempotency checks, then explicitly relax the current fail-closed guard for test mode only.
5. Configure a verified test sender or non-delivery mail sink for emails, and test retry/duplicate controls.
6. Fix GitHub Actions runner/usage issue for full CI; preserve proof for each SHA.

## Verified QA database tests before this branch
- `validate_company_acceptance_gate.sql`: PASS / HTTP E2E pending.
- `smoke_company_acceptance_role_denial.sql`: PASS for anon/authenticated denial.
- `smoke_company_acceptance_transaction_rollback.sql`: PASS membership/team/seats/audit.
- `smoke_company_acceptance_denials_rollback.sql`: PASS impersonation/replay/revocation.
- Post-run SELECT: zero synthetic auth users, test organizations, invitations and team memberships.

This branch is preparation for a genuine enterprise QA preview. It is **not** a production release, a finished full-stack E2E suite, or an instruction to merge into main or Zona de abordaje.
