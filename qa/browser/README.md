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

## GitHub Actions OIDC bootstrap (verified 1 Nov 2026)

The source-controlled job `.github/workflows/nara-qa-browser-image.yml` now builds this Dockerfile and pushes a QA-branch-specific tag to VCR without long-lived credentials. A real GitHub Actions execution (run 41290588526) completed checkout and Buildx successfully, then **failed at Vercel OIDC exchange** with `Not authorized` (HTTP 400). No image was published by that run.

**One-time account-owner authorization required:** In Vercel team `codezerov1`, open the [VCR OIDC policy setup](https://vercel.com/d?title=Add+a+VCR+OIDC+Policy&to=%2F%5Bteam%5D%2F~%2Fsettings%2Fbuild-and-deployment%3FaddOidcPolicy%3Dvcr). Configure **only**:
- GitHub repository `Garciloga/codezero`;
- workflow `.github/workflows/nara-qa-browser-image.yml`;
- branch `feat/nara-qa-master-modular-certification-20261031`;
- VCR registry **read-write**, restricted to the team/project scope; do not authorize deployment, production, or arbitrary repositories.

After approval, rerun only failed job `publish-qa-image` from run `41290588526` or make a controlled change to this Dockerfile and push to the QA branch. Its job summary will report an actual `sha256:<digest>`. Validate a **non-privileged** Sandbox from that digest before enabling fixtures.

**Only after a published image is verified**, configure the QA Preview branch variable:
```text
GARCILOGA_QA_BROWSER_IMAGE=nara-qa-browser@sha256:<64 hex digits from verified VCR image>
```

The runtime deliberately **rejects tag-only references**. Previous examples with `nara-qa-browser:qa-review-20261101` are obsolete for the executable runner and must not be enabled. Do not set `GARCILOGA_QA_BROWSER_E2E=1` or `GARCILOGA_QA_AUTONOMOUS_FIXTURES=1` before confirming QA attestation, broker and cleanup.

### Secretless fallback: prove Chromium on GitHub Actions

`.github/workflows/nara-qa-chromium-runtime.yml` uses GitHub-hosted Chromium (with no QA account credentials and no privileged access). The smoke launches headless Chromium and exercises a local input/click; **it cannot certify the four-role application journey**. GitHub Actions run `41290864158` was started to validate this path. If it passes, the remaining VCR image problem is specific to the Sandbox bootstrap, not GitHub's Chromium availability.
