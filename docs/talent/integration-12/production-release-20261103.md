# Talent production release — 2026-11-03

Application revision: `256367aac70c348de62a361ffbf58e75db7d9118`. Production deployment reached READY and is serving https://garciloga.com. Runtime changes merged through PRs #477 and #478; live payments and hosted-checkout CSP through #475 and #476.

## Owner release decision

E2E is advisory and follows release. Pending E2E is not a production deployment prerequisite and does not require repeated owner confirmation. This decision is persisted in AGENTS.md. Deployment does not imply full E2E certification.

## Module inventory

All eleven integrated fronts have production runtime configuration enabled: foundation/RBAC, CRM/vacancies, staff sourcing/network, candidate portal, interviews/assessments, simulations/evidence, Hiring Room/offers, placements/finance, intelligence, posthire/onboarding/30-60-90/mobility, and public commercial forms. The original PR/commit provenance remains in certification-registry.json.

Production opt-ins replace the prior unconditional QA-only gates for sourcing, posthire and public services. Authenticated roles, client/vacancy grants, RLS, consent and kill switches remain enforced. Public simulations expose authored cases; recording candidate evidence still requires authorized scope and consent. No outreach messages were sent.

Paid activation now also includes Intelligence, Outcomes and Network tenant flags. Existing false flags and revoked access are not overwritten. No customer enrollment, subscription or payment was fabricated. Public curriculum registration remains unchanged and restricted to lib/position-curricula/published.json.

## Executed verification

- PASS: production build, TypeScript and existing prebuild checks.
- PASS: 3 production-policy regressions, including explicit schema/production adoption, kill switches and tenant opt-in.
- PASS: 12 sourcing unit tests executed in the build.
- PASS: public HTTP 200 for /api/health (database=true), /talent, English/Portuguese/French variants, /talent/services/search, /talent/planes and /talent/simulaciones.
- PASS: public services render the signed lead form and link to subscription plans.
- PASS: all three plans render without the activation-pending notice.
- PASS: checkout GET returns 405, preserving POST-only checkout.
- PASS: anonymous sourcing request returns 404, consistent with staff-only access; authenticated sourcing workflow was not executed here.
- PASS: paid activation RPC remains inaccessible to anon/authenticated and executable only by service_role; its function includes Intelligence and Outcomes.
- OBSERVED: initial deployment-scoped error/fatal runtime log query returned no groups. This is not a long-term monitoring guarantee.
- NOT RUN: hosted authenticated E2E journey, real customer purchase, issuer decline/retry, end-to-end tax invoice reconciliation and all-role mobile/accessibility journeys. Follow up incrementally; no full certification claimed.

The first deployment attempt failed in the new Node test harness because an existing educational dependency used extensionless imports. PR #478 corrected the harness using the existing esbuild dependency; the subsequent build and all three assertions passed.

## Payments and legal disclosures

Existing live catalogue, checkout, signed webhooks, billing portal and Stripe Tax configuration remain enabled. Prior live tax calculation returned standard-rated Mexican VAT at 16%. No customer charge was made by this release. Tax settings do not establish legal/STPS authorization or CFDI certification; existing draft/legal disclosures remain visible pending specialist review.

## Rollback

Disable the affected optional TALENT_* module environment flags and rebuild the previous application revision. The previous billing-enabled application revision is `c3414f44e88c85004716e212ad0315b42cc2bda5`. Keep webhook reconciliation active and preserve schema/customer records. The additive activation-function change can be reverted to its prior flag array without dropping data; do not overwrite manually disabled flags or reactivate revoked grants.
