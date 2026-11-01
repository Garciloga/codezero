# Full Platform E2E Master — implementation status

This is an independent, incomplete certification scaffold. It does not use PR #385, Nara QA executors, production credentials or production deployments.

## Current behavior

- Discovers tracked App Router pages, route handlers and exported HTTP methods on every run; dynamic routes remain separate units.
- Inventories test files, workflows and integration-related files. Discovery is structural, not proof of all business behavior.
- Marks discovered units NOT_COVERED unless a full journey exists. No route smoke, unit test, synthetic session, HTTP 200 or build status earns full-flow credit.
- Runs existing isolated regression suites independently with max parallelism 2.
- Attempts a fail-closed Vercel Preview preflight against the evaluated head SHA and exact QA project lfbviwinvgcydgcpfezp.
- Runs public render/responsive assertions and a real QA session lifecycle only when isolation can be independently proven.
- Publishes master JSON/Markdown, per-unit status, module verdicts, local regressions and artifact links in the Actions run.
- Issues INCOMPLETE EVIDENCE while critical flows remain uncovered.

## Limitations requiring implementation

This PR does not complete the requested full audit. Real registration, Stripe Test checkout/webhook/renewal/proration, invoice upload/expense persistence, academic decisions/certification persistence, organization RLS and support ticket lifecycle tests are still NOT_COVERED. Android APK/emulator execution is not implemented; physical push evidence is BLOCKED. Visual checks detect horizontal overflow and runtime errors, not complete contrast/transparency/animation defects.

The present coverage numerator is deliberately zero: no available test proves a complete discovered functional unit. Future coverage needs explicit reviewed journey mappings and evidence validation, not URL matching.

No application data mutation or payment occurs in the new remote suite beyond QA login/session lifecycle. Existing regression checks run with fixed local validation credentials through certify-release.mjs. No cleanup of business records is needed by the added suite because it creates none.

## Execution

The PR event executes the master remotely without merging. workflow_dispatch is declared, but GitHub normally lists the Run workflow button only after the workflow exists on the default branch. This work must not merge itself merely to expose that button.

Environment qa uses VERCEL_TOKEN, variables VERCEL_TEAM_ID (optional) and PLATFORM_PREVIEW_DEPLOYMENT_ID (immutable dpl_ ID), independent PLATFORM_QA_EMAIL/PLATFORM_QA_PASSWORD secrets, and optional VERCEL_AUTOMATION_BYPASS_SECRET.

The Vercel preflight requires metadata that exposes both build and runtime NEXT_PUBLIC_SUPABASE_URL as the exact QA URL. If the Vercel API redacts or omits these values, it records BLOCKED and does not contact the application. A supported stronger attestation/provisioning path is needed to unblock such a deployment; setting a bare URL or trusting READY is insufficient.

Never put production identities or keys in this environment. No Stripe key is used by this scaffold.

## Evidence

Use the platform-master-SHA artifact and the Actions job summary. A missing/cancelled job or missing artifact never passes. Synthetic regressions appear separately and do not increase real E2E coverage. A previous PASS is not available as a trusted baseline, so failures are FAIL; REGRESSION cannot be inferred yet.
