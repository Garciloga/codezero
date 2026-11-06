# Nara publishing queue — QA validation log (2026-11-05)

## Scope
Environment: Supabase project `garciloga-qa` (`lfbviwinvgcydgcpfezp`), **not production**.
PR: #591; branch `feat/nara-safe-publishing-queue-20261105`.
No provider API calls, no cron/worker, no enabled `GARCILOGA_NARA_QUEUE_ENABLED` flag and no posts added to Buffer/Metricool.

## Applied only in QA
The following migration SQL was applied in sequence:
1. `20261105090000_nara_publication_queue.sql` (private schema/queue/receipts/audit).
2. `20261105093000_nara_atomic_dispatch_claim.sql` (atomic claim/fencing).
3. `20261105094500_nara_dispatch_receipts.sql` (uncertain response and confirmed receipts).
4. `20261105100000_nara_owner_queue_rpc.sql` (owner list/transitions).
5. `20261105103000_nara_owner_draft_authoring.sql` (draft create/edit with revision invalidation).
6. `20261105110000_nara_receipt_fk_index.sql` (receipt FK index, after performance advisor).
7. `20261105113000_nara_owner_receipts.sql` (owner-only confirmed receipt listing).
8. `20261105114500_nara_exact_owner_approval.sql` (guarded approval checking the exact hash, time and destination; legacy grant revoked).
9. `20261105120000_nara_owner_safe_cancel.sql` (owner can cancel only an untouched internal job before any dispatch attempt).

All nine migration applications returned `success:true`.

## Database read-back
- 3 private tables, all 3 with RLS enabled.
- 8 expected functions (including the guarded owner transition; the legacy transition remains installed but is not executable by service_role).
- `anon` and `authenticated` have no direct SELECT on `nara.publication_jobs`.
- `authenticated` has neither `USAGE` on `nara` nor direct EXECUTE on owner write RPCs.
- After the transaction test and `ROLLBACK`: `publication_jobs=0`, `publication_receipts=0`, `publication_audit_events=0`.
- The owner-only confirmed receipts RPC returned **zero** receipts; `anon` and `authenticated` have no EXECUTE grant on the function.

## Database integration test (transaction rolled back)
With the existing active QA owner, executed:
1. Create text-only draft.
2. Request approval.
3. Owner approves.
4. Owner moves approved item to scheduled.
5. Edit that scheduled item: revision advances to 2, status changes to pending approval, and approved_by/approved_revision are cleared.
6. Attempt to create identical content, destination and canonical social-account identity via the other provider: PostgreSQL raises `unique_violation` as expected.
7. Roll back the entire test. No lingering draft, no publishing.

This validates database behavior, **not** end-to-end UI, API session handling or external provider delivery.

## Security/performance advisor follow-up
- 3 new INFO notices (`rls_enabled_no_policy`) are intentional for the private, service-only schema; client roles have no grants.
- Performance adviser initially reported the proof_id foreign key as unindexed; added index and verified the Nara finding disappeared.
- Other advisor findings in QA belong to existing platform objects; do not claim global security clearance.

## Outstanding release gates
- GitHub CI, typecheck and test suite not yet confirmed green (logs previously unavailable).
- API and UI authenticated manual test for owner/nonowner, CSRF, status conflicts.
- Provider connectors/reconciliation and evidence that programmed != sent != published.
- Media preview and validation; existing media approvals remain blocked.
- No production SQL migration or feature-flag activation until the gates are reviewed.

## Provider-neutral dedupe
Server allowlist entries now require `accountIdentity`, a verified canonical social identity reused across Buffer and Metricool for the same social account. The server hash excludes the provider ID, and the DB unique index uses the canonical identity. **Do not invent a value**; identify the same social account on both providers before mapping.

## External-provider inventory
A read-only check found one LinkedIn post in Buffer and six posts in Metricool (four Facebook, one Instagram, one TikTok). See `docs/nara/EXTERNAL-PUBLISHING-INVENTORY-20261105.md`. These seven posts were NOT imported or changed.

## Additional guarded-approval QA
A separate `BEGIN/ROLLBACK` transaction successfully proved that mismatching content hash, target account or time blocks approval, while the exact reviewed fields permit approval and internal scheduling. Read-back confirmed `service_role` can execute only the new guarded transition, `authenticated` cannot, and the old endpoint is revoked for `service_role`. After rollback, the queue and audit counts remained 0.

## Read-only provider snapshot contracts
`lib/nara/provider-snapshot-parsers.ts` converts paginated Buffer post-list rows and Metricool scheduled posts to normalized observations. Both parsers intentionally return `complete:false`: these endpoints do not establish full provider history or a real publication receipt. They cannot initiate provider writes. Duplicate/ambiguous target mappings are rejected by `configuredTargets` before any draft can be created.

## Independent Vercel preview build — 2026-11-05
- **Target:** Vercel `codezero` preview, not production.
- **Commit tested:** `4fbd4d79918b4c7886a16ce51a216ef9c6a2164a`.
- **Deployment:** `dpl_2BrKTGpeKXj8uZCQSyZQsxwKERbF`, URL `https://codezero-5kqtdgjcp-codezerov1.vercel.app`.
- **Outcome:** `READY`; Next.js 16.4.3 optimized build, TypeScript verification and route generation completed.
- **Nara unit guards:** `test:nara:publishing` reported **47 passed, 0 failed**. Existing `test:nara` reported **127 passed, 0 failed**. Entire `prebuild` advanced to and completed `next build`.
- **Route evidence:** Next.js manifest includes `/admin/nara-publications`.
- **Limitations:** feature flag remains closed; no authenticated owner/non-owner browser session test, no API mutation in the preview, no service connections or posting. A `READY` deployment proves build/packaging, **not** E2E behavior or production readiness.
- **GitHub CI:** historical workflow results are still failed and need independent diagnosis; Vercel preview success does not rewrite those results.
- The PR may acquire commits after this pinned SHA. Do not extend the build claim to newer commits without another build.

## Owner-only cancellation — QA transaction
- Migration `20261105120000_nara_owner_safe_cancel.sql` returned `success:true` on `garciloga-qa`, NOT production.
- A rollback-only SQL test proved: draft cancellation; cancellation emits an immutable audit event; the unique content slot can be reused after cancellation; stale hash is rejected; a scheduled but never-claimed job can be cancelled; once `claim_approved_publication` creates a reservation, cancellation is denied even when the caller supplies the reviewed fields.
- Explicit post-test readback: `publication_jobs=0`, `publication_audit_events=0`, `publication_receipts=0`.
- `service_role` has EXECUTE for `public.nara_queue_owner_cancel_pending`; `anon` and `authenticated` do not.
- The UI button warns that cancelling **only affects Nara's internal queue**. It does not cancel or change jobs already scheduled through Buffer or Metricool.
- Browser-to-API session/role behavior and the latest preview build remain separate verifications; the rollback test alone does not certify the frontend.

## Phase 10 pinned preview result
- **Deployment:** `dpl_GpG9tbTy1y7HideF48t1YFHnnjxG`, URL `https://codezero-6y5xipuzg-codezerov1.vercel.app`.
- **Source SHA:** `bcff59a67f45fd39b954a048423815d60366a81a` (functional code and cancellation tests).
- **Vercel environment:** preview, not production, publication feature flag off.
- **Final Vercel status:** `READY`, build completed and deployed outputs.
- `test:nara:publishing`: **51 passed / 0 failed**; `test:nara`: **127 passed / 0 failed**.
- The complete Next.js build finished successfully. This does not replace authenticated owner/non-owner browser testing and does not validate real Buffer/Metricool publishing.

## Autonomous marketing / read-only Buffer gateway — QA update (5 Nov 2026)

### Additional QA migrations beyond the original nine
10. `20261105121500_nara_standing_autonomy_policy.sql`: revocable standing policy, no per-post approval and no advertising spend.
11. `20261105123000_nara_standing_policy_dispatch_guard.sql`: pause and policy revision block autonomous claims.
12. `20261105124500_nara_autonomous_quota_revision_fix.sql`: editing a job does not double count its own daily quota.
13. `20261105130000_nara_weekly_organic_quota.sql`: maximum three organic jobs per CDMX calendar week inside the internal queue.
14. `20261105131500_nara_single_publisher_guard.sql`: **single executor default `chatgpt`**; backend claims blocked until an explicitly verified handover.

All five later migration applications returned success in QA, making **14 Nara migrations applied to QA in total**. Production remains unchanged.

### Verified behavior
- Rollback-only DB tests: standing-policy autoscheduling without approving each post; daily limit; policy pause; revision-sensitive claim; edit without double counting; fourth autonomous post in same CDMX week rejected.
- Single-publisher transaction test: an internally scheduled autonomous job could NOT be claimed while `marketing_execution_authority.active_executor='chatgpt'`. No attempts, lease or receipt created.
- Privilege readback: anonymous users cannot select execution authority, and authenticated end users cannot execute `nara_queue_owner_execution_state`.
- Last QA readback showed `active_executor='chatgpt'`, `backend_ready=false`, 0 jobs, 0 receipts and 0 saved autonomy policies.

### New server-side Buffer read integration (code prepared)
- `lib/nara/buffer-readonly.ts`: bounded GraphQL post fetcher at fixed `https://api.buffer.com`, with server-only Bearer credential, strict organization/channel validation, maximum four pages, no write operations.
- `app/api/admin/nara-buffer/route.ts`: owner-authenticated, separately feature-gated GET, allowlisted corporate LinkedIn account, rate-limited, no sensitive tokens in responses.
- `app/components/nara-buffer-monitor.tsx` and owner dashboard show scheduled/sent/error states separately. A Buffer response is always marked `crossProviderCoverageComplete:false`.
- `tests/nara-buffer-readonly.test.mjs` covers authorization guards, pagination, errors, cross-account and malicious responses. Node/Vercel run is **pending final result for the current SHA**.
- The existing Buffer connection in ChatGPT is **not** a server API key for Garciloga. No real HTTP test using a backend secret has been performed. A key would have to be stored in the Vercel server secret store.
- Metricool Advanced/Custom API is paid; retain the existing ChatGPT connector under the zero-extra-budget rule. Do not activate a second publisher.
- Configuration and source references: `docs/nara/BUFFER_READONLY_BACKEND_20261105.md`.

### Release status
PR #591 is still a draft. Current branch has advanced beyond the previous verified READY deployment. The latest preview build, typecheck, owner/nonowner authenticated UI verification and reconciliation with latest `main` remain separate release gates. Do not promote to production based solely on SQL QA.

## Phase 11 QA: autonomous editorial intelligence and metrics
- Migrations 15 and 16 in QA:
  - `20261105133000_nara_marketing_metric_samples.sql`: private immutable provider metrics snapshots, RLS and owner-only read RPC.
  - `20261105134500_nara_buffer_metrics_ingest.sql`: service-only idempotent ingestion from trusted server source; owner reads only newest snapshot per post.
- Both migrations passed a SQL transaction preflight, then applied successfully in `garciloga-qa` **only**.
- Rollback tests passed: initial metric sample insert and owner read; update rejection by immutable trigger; repeated ingestion of an identical sample adds zero records; a newer sample is readable as one latest post snapshot; invalid impression/interaction counts are rejected.
- Privilege readback: `anon`/`authenticated` cannot call writer or owner metric reader; `service_role` can. No table rows persisted from QA tests.
- QA readback after tests: 0 metric samples, 0 publication jobs, 0 receipts, 0 saved policies, `active_executor=chatgpt`.
- SQL advisors: 6 intentional INFO notices about private RLS tables without client policies (no direct grants); 2 unused-index INFO notices because the queue is empty. No newly identified high-severity Nara lint.
- Current code adds `lib/nara/editorial-intelligence.ts`, `lib/nara/buffer-performance.ts`, the protected `/api/cron/nara-buffer-metrics` metric-only route, owner editorial API and UI. These do not post to social networks.
- First new build at SHA `3db77e5` failed in Node tests because runtime TypeScript imports lacked extensions. Fixed in SHA `22a0752` and verified by an independent Vercel **READY** preview of SHA `b7599657f27304282a7bdf89c2c1e3b1b6d8b2d5`, deployment `dpl_2zd5TbbnwguPjsRCj4JbKQiHnAxn`, URL `https://codezero-53dj3pfo6-codezerov1.vercel.app`. That build completed prebuild, Next.js and TypeScript.
- A final preview was requested for SHA `392ffce50aa3751231016c66de8ff7cbb94e6aba`, deployment `dpl_HZNxjyZJJ72Yoi21zm9kojrhLXif`, reached **READY** at https://codezero-88dr8hdmf-codezerov1.vercel.app. The prebuild suite, Next.js compilation, TypeScript and route generation all completed.
- `CRON_SECRET` and provider key are not configured by this PR, and no Vercel Cron schedule is enabled. Real Buffer metrics ingestion has NOT been tested with a legitimate API key.
- No migrations to production, no code merged to `main`, no new publisher enabled.

## Phase 12: Buffer one-attempt scheduler and sent receipts — 5 Nov 2026
- Migration `20261105140000_nara_buffer_outbox_at_most_once.sql` and `20261105141500_nara_buffer_pre_send_policy_recheck.sql` applied successfully to **garciloga-qa only**. Nara QA migration count: **18**.
- Added private `nara.buffer_outbound_attempts` table, unique job/claim/dispatch key; no browser access, RLS enabled. Legacy `nara.claim_approved_publication` is no longer executable by `service_role`.
- Rollback QA: with `active_executor='chatgpt'`, no buffer job can be claimed. After simulating a verified `backend` cutover in a transaction, the first claim creates exactly one outbox attempt; the second claim returns none.
- `accepted_scheduled` results in `external_scheduled` **without** a publication receipt. A subsequent independently observed Buffer `sent` with exact provider ID creates immutable receipt and marks `published`. Another attempt at the old claim fails.
- Unknown provider response marks job `reconcile` and never makes it eligible for another claim. A paused standing policy rejects `nara_buffer_verify_attempt` even after an attempt was reserved.
- Security readback: `active_executor='chatgpt'`, `backend_ready=false`, `cutover_verified_until=null`, 0 jobs, 0 outbox attempts, 0 receipts, 0 active policies. `anon/authenticated` have no execute grants on the worker RPCs; the legacy claim lacks service role EXECUTE.
- Two cron route files are **not** included in `vercel.json` and their feature flags are absent/off by default. No actual Buffer createPost call has been made.
- Mocked HTTP regression file: `tests/nara-buffer-publisher.test.mjs`, invoked from `test:nara:publishing` in `prebuild`.
- First Vercel preview `dpl_6F2x1YVPmfJFyST7f48ZHyZP6cus` failed a Node TypeScript parser check because delimiters in the new query template were escaped. Corrected on `a07fde4`. The next preview `dpl_FLs66snSXrJzDSfu8Qavz8XM4MR8` passed its Node suite and code compilation but initially failed TypeScript narrow typing for the Buffer status. Corrected in `7ac1b32`. A fresh preview `dpl_H9XF39CciFvdEg7MEVxQnc75DuxW` was requested; validate the final status separately.
- No merge to main, no changes to production, no publication worker turned on. Prior to a backend cutover, disable the existing ChatGPT publisher and reconcile Buffer and Metricool; the owner does NOT need to approve every post.

## Fase 15 · Medios orgánicos y plan semanal autónomo (5 nov 2026)
- **Migración #20 aplicada solo a garciloga-qa:** `20261105144500_nara_autonomous_weekly_ideas.sql`. Ideas `idea_only` privadas, inmutables, máximo 3 ranuras por semana CDMX, idempotencia por semana, propietario y política delegada. No pertenece a `publication_jobs` y no genera solicitudes a Buffer/Metricool.
- QA reversible `BEGIN/ROLLBACK`: primera preparación de semana guardó **2 propuestas**, segunda ejecución idéntica guardó **0**, consulta de propietario devolvió **2**, trigger impidió cambios de texto y se verificó que **no había publicaciones** creadas. No quedaron datos de prueba.
- Nueva ruta `/api/cron/nara-editorial-plan`: requiere `CRON_SECRET`, `GARCILOGA_NARA_OWNER_ID` y `GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED=1`. **No está habilitada ni programada**. El camino de ejecución guarda ideas, nunca envía.
- `lib/nara/weekly-calendar.ts`: cálculo lunes CDMX, compatible con límites de semana y zona horaria de la política.
- `lib/marketing/nara-organic-assets.tsx` + `/api/marketing/media/nara`: ruta pública de PNG, combinaciones de tema/idioma/red/variante con entrada estricta. Verificación HTTP en preview `dpl_CFXFxPzYSQaiKMGNjkZZZDr7bHVC` **READY**: Instagram ES **200 PNG 1080×1350**, TikTok EN **200 PNG 1080×1920**, tema inválido **400**.
- `app/components/nara-video-export.tsx`: salida vertical 1080×1920 con MediaRecorder local, sin sonido ni API adicional; todavía sin prueba de navegador/Android. No subida ni publicaciones automáticas.
- Nuevas pruebas `tests/nara-organic-media.test.mjs`, `tests/nara-autonomous-weekly-plan.test.mjs` agregadas a prebuild.
- El primer prebuild integral `dpl_fPP5Rsa1PeHVeUXenSQRQZTuEfgS` falló por `ERR_MODULE_NOT_FOUND` (import de `editorial-intelligence.ts` sin extensión en el parser compartido), **corregido en `4c5602afcd1d4016600c922319d4b35cd19aae32`**. Segunda preview `dpl_FBt2JSotehwniULVD339R3rX49o7` enviada, estado final aún por confirmar.
- La rama permanece **draft**, sin despliegue de producción. Los límites de publicación y el único ejecutor actual ChatGPT continúan intactos.

## Fase 16 · Puente de observaciones externas (5 nov 2026)
- Migración Nara **#21** `20261105150000_nara_connector_observation_bridge.sql` aplicada exclusivamente en `garciloga-qa`, con preflight SQL correcto y sin modificaciones en producción.
- Tabla `nara.connector_observations`: RLS, sólo servicio, registros inmutables y únicos por proveedor/cuenta/post/fecha. El origen `chatgpt_connector_attested` significa que una ejecución autorizada lo registró, **no** que Metricool/Buffer lo firmaran ni que el backend pueda publicar.
- `BEGIN/ROLLBACK`: se registró un Metricool `PENDING` de prueba, lectura 1, intento repetido 0, modificación rechazada; 0 recibos, 0 intentos de envío y 0 certificados de traspaso. Sin registros persistentes.
- Permisos: `anon` no puede ejecutar la ingesta; usuario `authenticated` no puede ejecutar `nara_editorial_prepare_week`; `service_role` conserva acceso a la ingesta. `active_executor='chatgpt'`, `backend_ready=false`.
- API owner-only `/api/admin/nara-connector-observations` no tiene POST y siempre responde `providerVerified:false`, `publishedReceipts:false`, `automaticHandoverAuthorized:false`. Test `tests/nara-connector-observation-bridge.test.mjs` en `prebuild`.
- Sin ingesta real activada desde la tarea de ChatGPT. La integración requiere comprobar el acceso del conector Supabase en la automatización antes de afirmar sincronización autónoma.
- La compilación nueva del HEAD `e1ed358bf2e36b34815ef5b382642a910b182788` se lanzó a la vista previa `dpl_13aNyBjXfo9ou9kiJbT8PSfYxs9y`; verificar estado final antes de usar READY.

## Fase 17 · Materialización autónoma de borradores de la próxima semana
- Migraciones nuevas `20261105151500_nara_weekly_ideas_to_drafts.sql`, `20261105152500_nara_weekly_draft_duplicate_guard.sql` y `20261105153500_nara_draft_partial_unique_conflict.sql` aplicadas **solo a garciloga-qa**. Protegen unicidad, permisos de propietario, idempotencia, fecha de la semana y estado exclusivamente `draft`.
- Una primera QA encontró que `ON CONFLICT(editorial_idea_id)` no coincidía con el índice único parcial; el SQL se corrigió a `ON CONFLICT(editorial_idea_id) WHERE editorial_idea_id IS NOT NULL`, y se aplicó la corrección. El segundo ensayo `BEGIN/ROLLBACK` terminó sin errores.
- Prueba revertida: guardó una idea para la próxima semana, la materializó como borrador **1 vez**, el segundo intento devolvió **0**, no se otorgó aprobación ni se reservó ningún intento HTTP, y la repetición del mismo slot dentro del lote fue rechazada. `authenticated` no tiene privilegio de ejecutarla; ninguna fila de prueba persistió.
- Cron editorial incorpora flag independiente `GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED` apagado por defecto, no está en `vercel.json`.
- Test `tests/nara-idea-draft-materialization.test.mjs` incorporado al prebuild. Vista previa nueva solicitada `dpl_FrGzWu1uVGF5ph7qNk78pdcoVNGD`, estado final por verificar.
