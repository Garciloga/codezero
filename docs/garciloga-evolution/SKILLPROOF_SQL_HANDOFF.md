# Garciloga Evolution · SkillProof SQL handoff (NOT INSTALLED)

## Current status
The server API and session-scoped repository adapter exist on PR #293. The four RPCs below do **not** yet exist in the database. By design, SQL errors produce UNAVAILABLE (HTTP 503), never a successful credential or an automatic competency grant. The HTTP route is disabled unless the existing sandbox guard AND GARCILOGA_EVOLUTION_SKILLPROOF=1 are true. Production and Stripe are unchanged.

## Four required RPC contracts
- evolution_skillproof_evidence(p_org,p_subject,p_evidence_ids): returns a complete, unique, authorized array of current VerifiedEvidenceFact, including **independent reviewer identity**, verification status and source revision. Read via authenticated JWT. The existing learning_evidence_history alone does not expose all these attributes: **never invent reviewerUserId or revision**. Do not fill gaps from simulated Prisma outcomes or self-ratings.
- evolution_skillproof_read(p_org,p_proof): returns the correctly scoped, fully versioned ProofReviewRecord or NULL if invisible/missing. Do not expose other employees' records without explicit permission.
- evolution_skillproof_open(p_proof,p_org,p_subject,p_competency,p_sources,p_requested_at): atomically verifies auth.uid()=subject, active org membership, evidence identity/tenant/current revision and independent human review, inserts a pending record and associated source pins, returns written/exists/denied. Never accepts an arbitrary claimed actor from client JSON.
- evolution_skillproof_apply(p_org,p_proof,p_request,p_kind,p_expected,p_reason,p_at): transactionally locks record, reads auth.uid(), rechecks active membership and role, rejects self-review, verifies current source revisions on approval and reviewer separation, checks status transition and expected revision, records exactly one immutable event and advances revision atomically. Identical action-id payload is an idempotent replay (server timestamp may differ); mismatched replay is conflict.

## Schema/permission requirements, before enabling the RPCs
1. Design durable review and append-only audit tables with unique (organization_id, proof_id) and (organization_id, proof_id, action_id), source pin revision constraints and no cross-tenant foreign keys.
2. Prefer a private unexposed schema, explicit REVOKE ALL from anon/authenticated on tables, RLS (defense-in-depth) and indexes on organization_id, subject and reviewer. Any exposed table must have RLS + carefully scoped grants.
3. If a privileged routine is unavoidable, explicitly REVOKE EXECUTE FROM PUBLIC and anon, GRANT only authenticated, set a fixed safe search_path, use auth.uid() with an active live membership lookup and never accept p_actor from a browser. Review SECURITY DEFINER risk before any install; otherwise use security-invoker with correct RLS.
4. Confirm how the canonical academic reviewer identity, revision and revocation are exposed BEFORE allowing approvals. If unknown, abort approval fail-closed.
5. Execute simultaneous review/revoke/replay requests against **disposable PostgreSQL** with a JWT/RLS test harness; prove only one writer wins and events cannot be injected, edited or erased.
6. Generate an actual migration using the available Supabase CLI when configured, review its diff and rollback and test locally. **Do not create a guessed migration filename** or run db push/apply_migration on any remote Supabase project.
7. Keep product and public feature flags OFF until explicitly approved; QA/E2E are optional for ongoing coding but a missing RLS check is NOT a certification.

## Present code and tests
- lib/future-modules/skillproof-application.ts
- lib/future-modules/skillproof-supabase-repository.ts
- app/api/evolution/skillproof/route.ts
- tests/skillproof-application.test.mjs
- tests/skillproof-supabase-repository.test.mjs

The pure application service is reusable in unit tests and does not assume that a successful local transition persisted to the database. All real commits must be made by the RPC atomically.

## Career GPS
- lib/future-modules/career-gps-catalog.ts enforces current matrix/catalog revisions and suggests only published, enabled activities resolved through the existing canonical competency catalog port. It never turns a suggestion into a validated skill.
- User-session reads, subject ownership and UI are still separate integration work.
