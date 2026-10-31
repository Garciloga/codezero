# Nara QA Master — Anonymous browser boundary evidence (2026-10-31)

## Scope and provenance

- Result: **PASS — 7/7 checks** (server QA attestation + six anonymous route denials).
- Target: isolated Vercel Preview **dpl_9oWEdb1N5z8RBM5Mma7LmSmzg1gi**, source SHA `48becfb3b59c4a26eb9c4ac324278a9f5e81b780`.
- Supabase project: QA only, ref `lfbviwinvgcydgcpfezp`; server `/api/qa-master/attestation` returned the exact SHA, `environment=qa` and expected project ref.
- Runner: `scripts/qa-master-anonymous-browser.mjs`, branch `feat/nara-qa-master-modular-certification-20261031`; executed from disposable remote Vercel Sandbox `nara-qa-anonymous-20261031` using Chromium.
- Execution time: **2026-10-31 13:50:41–13:50:46 UTC**.
- No real accounts, privileged credentials, writes, Stripe calls, screenshots, traces or QA fixtures were used.

## Browser checks

| Check | Result |
| --- | --- |
| Attestation of QA environment, project and SHA | PASS |
| Anonymous request to `/profile` denied | PASS |
| Anonymous request to `/admin` denied | PASS |
| Anonymous request to `/help/tickets` denied | PASS |
| Anonymous request to `/notifications` denied | PASS |
| Anonymous request to `/dashboard` denied | PASS |
| Anonymous request to `/inicio` denied | PASS |

**Important interpretation:** Several server-rendered Next.js pages initially respond with HTTP 200 as part of a streamed client redirect. The runner now waits for the final `/login` route and confirms that a genuine password form is present. A transient 200 is **not** a pass by itself. The earlier false failure for `/dashboard` was fixed and independently re-executed.

The runner records only check IDs, statuses, reasons, HTTP status and target SHA/deployment ID. Temporary Vercel Share credentials and browser cookies are never written into the evidence or this repository.

## Technical regression gates

- `node --test tests/qa-master-anonymous-browser.test.mjs`: **5 PASS, 0 FAIL** on the remote runner.
- Actual Chromium browser run: **7 PASS, 0 FAIL, 0 BLOCKED**.
- `fixtureCreated=false`; `certified=false`.
- The QA-only fixture flag was returned to **0** and the runner has no authorized write path.

## Certification status / pending

**NOT A MODULE CERTIFICATE.** These seven checks validate only the anonymous-access boundary. Still required: protected authentication workflow with four independent temporary QA identities; signed fixture creation and guaranteed teardown; real transaction E2E per module; organization A/B RLS; Stripe Test; Android physical device; email sink; evidence for the same reviewed release SHA. The GitHub Actions protected runner remains unresolved and is not a prerequisite for this standalone read-only browser check.

Source: draft PR #385. Never merge or deploy the QA-only branch to production as a shortcut.
