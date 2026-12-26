# Garciloga · Free Organizations · Release 2026-11-04

## Product contract
- Every verified active Garciloga account can create **one** free organization.
- One organization owner (not counted in employee quota) and **five employees maximum**.
- Pending, unexpired invitations reserve employee places; duplicate invitations are idempotent; invitations expire after seven days.
- Organization owner can rename, invite by private link, revoke invitations and remove employees.
- Invited employees must sign in with the same verified email.
- The free organization has a basic member directory and personal Free access. No payment, Stripe subscription or contract is created.
- Free organization tables do not create rows in paid `organizations`, `organization_contracts`, `organization_memberships` or `company_seat_orders`. Consequently, company billing, Harkat, Talent, paid reports, team analytics and paid RPC access are not enabled by the free organization.
- Upgrading **without losing the free directory** is not yet implemented. Public CTAs link to paid-plan information, not a fake one-click conversion.

## Security model
- New tables have RLS enabled and no direct browser data API rights.
- Sensitive reads use the server-only service-role client **after** verifying session and organization membership; only owners may read email addresses in invitations.
- Mutations use service-role-only invoker RPC functions with explicit actor, owner, verified-email and quota checks. All RPCs revoke PUBLIC / anon / authenticated EXECUTE.
- Organization and member operations lock the organization row, including concurrent invitations/acceptance.
- POST endpoints require same-origin request and rate limiting. Authenticated clients never control the acting user id.

## Files
- Migration: `supabase/migrations/20261108100000_free_organizations_five_employees.sql`.
- Services: `lib/free-organization-server.ts`.
- Routes: `/organizations/free`, `/organizations/free/{id}`, `/organizations/free/join?id={inviteId}`.
- API: `/api/organizations/free`, `/api/organizations/free/accept`.
- Entry points: Empresas, Mi perfil, Mis equipos, navegación personal.
- Login preserves the exact whitelisted invite URL.

## QA evidence
- Supabase QA project `garciloga-qa`: migration applied successfully.
- One SQL transaction tested creation, owner isolation, verified-email matching, invitation idempotency, acceptance, five-seat quota, freeing seats on removal, renaming and isolation from paid `organizations`; the transaction was rolled back.
- QA free organization / members / invites / audit records remained at **zero** after rollback.
- SQL privilege checks: `authenticated` cannot read tables or execute create; `service_role` can execute.
- Frontend build and authenticated browser journey: **not yet verified**. Do not report E2E PASS.

## Production release order
1. Merge the PR only after TypeScript/build checks and an authenticated preview review.
2. Apply the repository migration to production Supabase **once** through the standard migration runner; check `public.free_organizations` exists and direct authenticated privileges remain denied.
3. Deploy the merged Git SHA to Vercel production.
4. Confirm the public CTA -> login -> create -> directory path.
5. Use a verified QA-style product account (not a fake billing contract) to create a free organization, invite five employee accounts, reject a sixth, revoke, and test free capacity. Never modify actual client records for tests.
6. Verify free members cannot access paid organization pages/API and no Stripe activity was created.
7. Review application logs and audit entries.

## Rollback
Revert application deployment to the prior stable Git SHA. Keep the new tables in place to preserve user data; do not drop them or purge memberships as part of rollback.
