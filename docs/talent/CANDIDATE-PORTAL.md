# Talent 04 — Candidate Experience + Career Concierge

Issue #446. Base: PR #455, commit `7cded714d9df9e1c1fc1682ddff297ede9ee14ae`, contract 1.0.0.
Branch: `feature/talent-04-candidate-portal`. Development/QA only; no deployment or production database changes.

## Entry points and behavior

- `/talent/candidato/<organization UUID>` (Spanish entry) and `/talent/candidate/<organization UUID>` share the same implementation.
- Existing `/login` provides registration, email confirmation, password login and recovery. The login return destination accepts only the fixed candidate route plus a UUID; arbitrary redirects remain disallowed. After confirming a registration email, return to the original invitation.
- Confirmed, active users explicitly activate their candidate profile. Atomic enrolment matches the confirmed Auth email, deduplicates the tenant's candidate record and rejects an existing link owned by another user. No editable Auth metadata establishes permissions.
- Private professional profile with experience and declared skills; rectification atomically updates the foundation candidate name. Verified email/ownership cannot be edited through the portal.
- Explicitly published vacancy projections, search and modality filters. Source vacancy must still be open at application time. Transactional application records processing + employer-sharing consent together with the application; duplicate active application guard comes from #455.
- Application status/history, withdrawal, own interview invitations, due dates in UTC, candidate-safe case instructions and a single immutable response per case. Internal assessments, pipeline comments and draft offers are never requested or serialized.
- PDF-only CV/certificates/portfolio/work samples, maximum 5 MiB. Private bucket, server-generated paths, streamed-body ceiling, MIME + PDF signature checks. Download rechecks the current verified session and RLS; attachment disposition, no public/signed links. Delivery explicitly shares only the chosen case attachment with reviewers authorized on that vacancy. A delivered object cannot be deleted/replaced by the candidate. Files are not automatically copied into employer evidence rooms.
- Persistent process inbox, outgoing candidate messages, privacy requests, granular append-only consent and revocation, metadata/response JSON export plus separate file downloads. A privacy request is a tracked human work item, not immediate deletion of legally retained records.
- Career Concierge is deterministic orientation using the selected published vacancy and declared skills: interview preparation, STAR practice, case structure, competency gaps and suggested practice routes. No opaque score, automated hiring decision, employment promise, external model call or candidate fee.

## Ownership and schema handoff (merge dependency)

The instructions in `CODEX-12-PROMPTS.md` and `FOUNDATION.md` reserve `lib/talent/core/**`, `lib/talent/server/authz.ts` and Talent migrations for front 01. This PR changes none of them.

The required additive schema is executable at [`schema-proposals/candidate-portal.sql`](schema-proposals/candidate-portal.sql). It was generated via Supabase CLI `migration new` then retained as a proposal outside the migration directory so it cannot be auto-applied ahead of its owner/dependency. Front 01 must adopt/version it in a new migration **after** `20261105090000_talent_foundation.sql` and approve the contract extension before integration. Do not run `db push`/`db reset` against a linked project.

Proposed public tables:

| Table | Purpose / access |
| --- | --- |
| `talent_candidate_profiles` | Private candidate career data, no staff read policy |
| `talent_candidate_vacancies` | Deliberately published candidate-safe copy; service-only publication |
| `talent_candidate_preferences` | Append-only connection/optional-contact decisions; candidate only |
| `talent_candidate_documents` | Private file metadata; candidate only |
| `talent_candidate_tasks` | Public-to-candidate instructions; application-scoped candidate/reviewer reads |
| `talent_candidate_submissions` | Candidate submission, explicitly disclosed response/attachment to assigned reviewers |
| `talent_candidate_messages` | Own inbox; tenant owner/recruiter read for processing |
| `talent_candidate_privacy_requests` | Own requests; tenant owner read, service-controlled processing |

RLS is enabled everywhere with explicit grants and revocations, including default-privilege defense. Candidate inserts carry ownership checks; profile ownership columns are not writable; submission attachments must resolve to the same tenant/candidate. Candidate withdrawal cannot change stages or other application fields. Source tables gain narrow candidate policies/guards without removing staff policies. RPCs use SECURITY INVOKER. Enrolment is executable only by service_role after the server verifies session, account state and flags; it runs atomically and verifies confirmed email again in Auth. The privileged flag read returns configuration only; all candidate data goes through the user's RLS client.

**Dual roles:** the portal additionally filters candidate_id on all own tables and own application IDs for interviews/tasks. A person who is also a recruiter cannot use this portal to obtain another candidate's dossier through staff RLS grants. Candidate pages/API return no-store responses; no shared session/data cache.

## Integration contracts

Fronts 02/03/05/07/10/12 should consume the types in `lib/talent/candidate/model.ts` and the proposed schema after front 01 approval:

- Vacancy publication: authorized server copies only reviewed title/description/location/modality/required_skills into `talent_candidate_vacancies`, then explicitly marks `published=true`. Recheck source vacancy status; never copy private recruiter notes into this projection. Closing a source vacancy prevents new applications even if publication becomes stale.
- Interview invitations reuse foundation `talent_interviews`. Display schedule/status and UTC timezone, never an interviewer note. Calendar acceptance/rescheduling requires the interview provider; no external calendar is provisioned here.
- Cases: authorized assessment server writes `talent_candidate_tasks` referencing an application in the same tenant. Candidate responses persist in `talent_candidate_submissions`; reviewers read only assigned applications. `document_path` must match the selected private document and is fixed with the submission. Storage reviewer read follows this disclosed path, not all candidate files.
- Inbox: authorized communications server writes `direction='team'` only after resolving the recipient tenant/candidate and process basis. Candidates can write only `direction='candidate'`; no email/Slack/SMS is sent from this module. External optional notifications must recheck the latest `communications` decision immediately before delivery and respect foundation processing/marketing consent. External delivery/provider wiring is **pending integration**.
- Privacy: owner/service handles requests under the existing data-rights procedure, updates status and determines retention obligations. Portal does not promise instant global erasure.
- Academy (`/programas`), Passport (`/pasaporte`) and decisions (`/decisions`) are **consent-gated personal navigation adapters**. The endpoint rechecks current preferences before returning a fixed internal destination. Revocation blocks the portal adapter; underlying services retain their own authorization. No educational performance is imported, exported or recruiter-readable. Fine-grained educational evidence transfer (specific evidence + recipient + purpose + expiry) is **pending a separately reviewed adapter**. No blanket connection permits that transfer.
- Candidate Representation/paid coaching is excluded. Any future paid service requires separate legal review/transparency and cannot charge for placement.

## Flags and QA setup

Defaults are OFF. Server requires `TALENT_ENABLED=1`, enabled tenant rows `talent.core` and `talent.candidate_portal`, and no `TALENT_FLAGS_DISABLED` override. No default-on row or env value is added. The DB also rechecks active account and tenant flags for portal resources; disabling a tenant flag revokes candidate file access. Existing foundation rules remain in force for source rows.

Required QA runtime: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, server-only `SUPABASE_SECRET_KEY`, plus existing verified signup/login setup and rate-limit RPC. No secrets are included in this PR. Restore a validated baseline into a disposable QA database, apply #455, then apply the approved proposal under front 01 ownership. Enable flags only on that QA tenant. Seed actual candidate accounts and reviewed vacancies using authorized provider tooling. Do not fabricate production credentials or use a production database for these checks.

## Verification and remaining gates

Commands:

```sh
npm ci --ignore-scripts
npm run typecheck
npm run test:talent:candidate
npm run test:talent:candidate:db
npm run test:talent
npm run test:talent:db
npx playwright install --with-deps chromium
npm run test:talent:candidate:browser
```

The independent CI workflow `talent-candidate-qa.yml` runs these checks without any production credential or migration application.

| Check | Result | Evidence / limit |
| --- | --- | --- |
| TypeScript | PASS | Entire repo `npm run typecheck` |
| Candidate domain | PASS | 4 tests: validated profile, declared-skill gaps, revocation and flag defaults |
| Session/API boundaries | PASS | Verified/unconfirmed/suspended users, flags, dual roles, own exports, CSRF, application consent; mocked SDK dependencies |
| Candidate SQL/RLS/Storage policies | PASS | 10 scenarios against actual SQL in disposable PGlite with minimal baseline/Auth/Storage stubs |
| Foundation regression | PASS | 9 contract tests + 13 PGlite blocks from #455 |
| Mobile/desktop React flow | PASS | 390/1440 px, explicit consent → apply → status → Concierge, all tabs without horizontal overflow, 44px targets, no console errors; HTTP transport mocked |
| Next.js actual API compilation/flag-off | PASS | `404`, `{"error":"TALENT_DISABLED"}` with global flag unset/off |
| Full Next.js page + real Auth/Storage flow | BLOCKED | No configured Supabase runtime credentials/validated QA database; root layout requires them. Local generation of localization sections was necessary before this check. No full-stack E2E PASS claimed |
| Real project schema/advisors/concurrent sessions | BLOCKED | Foundation #455 already requires real-baseline QA; candidate schema needs front 01 adoption |
| External notifications / educational evidence import/share | PENDING | Provider adapters above; intentionally no automatic data transfer |
| Localization | ES | Candidate labels/statuses localized in Spanish; EN/PT/FR translation coverage remains an integration gate |

Artifacts: `reports/talent-candidate/browser-results.json`, screenshots at 390/1440 px, and local test output. The browser harness uses the actual portal component, not a second visual implementation, and clearly labels its mocked transport. Do not interpret it as production or full-stack certification.

Additional release gates: real Auth signup/login/confirmation and session expiry; signed-in two-candidate/two-tenant browser runs; actual Supabase Storage upload/download/revocation; security advisors on disposable QA; virus-scanning/quarantine provider before exposing files outside attachment download; external message delivery opt-in/revocation; human accessibility review in the full global shell; legal/privacy retention review. PDF signature checks are not malware scanning. No launch, merge or production activation is authorized by this delivery.
