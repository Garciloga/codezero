# Nara QA Browser Image — One-time bootstrap (QA only)

Nara QA will use a **prebuilt image** in the project's Vercel Container Registry (VCR). This avoids npm DNS downloads, native library setup and Chromium downloads during each QA run.

## Preconditions
- Scope: Vercel team `codezerov1`, project `codezero` only; no production promotion.
- Source: `qa/browser/Dockerfile` from reviewed PR #385. Chromium and Node packages are installed when the **image is built**, not when a QA run starts.
- A working Docker Buildx host and Vercel CLI authorized for the team's registry are needed **once**. GitHub Actions currently fails before executing steps, and Vercel Sandbox npm DNS previously returned `EAI_AGAIN`. Neither condition has been resolved by the source changes.
- Never paste or commit Vercel tokens. Authenticate using Vercel CLI's existing login or a short-lived project-scoped OIDC flow.

## Build and publish (after reviewed Dockerfile and registry access)
```bash
vercel link --yes --project codezero --scope codezerov1
vercel vcr login docker
docker build -f qa/browser/Dockerfile \
  -t vcr.vercel.com/codezerov1/codezero/nara-qa-browser:qa-review-20261101 .
docker push vcr.vercel.com/codezerov1/codezero/nara-qa-browser:qa-review-20261101
```
This is a *command guide*, **not** an assertion that the image exists. Prefer an immutable release tag derived from a reviewed commit; check the pushed digest.

Then set **only the QA branch's Preview environment**:
```text
GARCILOGA_QA_BROWSER_IMAGE=nara-qa-browser:qa-review-20261101
```

## Enable autonomously, in two separate safety stages
1. Confirm the image boots in a disposable Sandbox with `networkPolicy=deny-all`, can import Playwright and Supabase JS and launches real Chromium **without QA credentials**. Record the image tag and actual runtime SHA.
2. Ensure a protected target Preview with the exact QA Supabase project and SHA and a working QA-only fixture broker, where the privileged Supabase key never leaves the server. Then set, scoped to QA Preview only, `GARCILOGA_QA_BROWSER_E2E=1`, `GARCILOGA_QA_AUTONOMOUS_FIXTURES=1`, and `GARCILOGA_QA_BROWSER_AUTORUN=1`. The browser dispatcher invokes exactly one guarded runner per QA build, checks identity and cleans fixtures. Do not change these while the image is absent or unverified.

## Independent evidence and safety gates
- `npm run build` runs the Auth/RLS/Support smoke automatically on the QA Preview branch.
- `scripts/qa-master-readiness.mjs` records machine-readable `reports/qa-master/readiness.json` and `NARA_QA_READINESS` in build logs. This remains `BLOCKED` until all runtime prerequisites are configured, and never claims E2E certification.
- The remote runner must verify SHA + QA ref via `/api/qa-master/attestation`; use role-specific temporary accounts and guarantee teardown before PASS.
- The GitHub Actions fallback stays broken if jobs contain zero steps; no amount of code inside those jobs can repair missing runners.
- No production changes, no credentials in VM or artifacts, no automatic merges.
