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


## Actual QA run — 2026-10-16, latest verified results

### Database integration (Supabase QA only)
Six **additional real PostgreSQL** probes succeeded with synthetic data and rollback:
- `supabase/qa/smoke_company_rls_two_tenants.sql`
- `supabase/qa/smoke_company_invite_capacity_rollback.sql`
- `supabase/qa/smoke_company_contract_legacy_bypass_rollback.sql`
- `scripts/qa-tenant-read-isolation.sql` (12 own/cross tenant checks, six anon denials)
- `scripts/qa-training-team-rls.sql` (eight team RLS checks)
- `scripts/qa-training-manager-offboarding-rls.sql` (11 offboarding/RLS checks)

The four existing acceptance probes in the same session also passed. All were executed against project ref `lfbviwinvgcydgcpfezp`; none are browser/HTTP E2E. No synthetic tenant or Auth fixtures were intentionally persisted.

### Vercel automated QA build
- QA build `dpl_9FJYGmZttLwUErY5NVcubLiihFqz` **FAILED intentionally** when the test gate found a stale assertion (it required literal `status:413` although route emits the same status via conditional `?413:400`). Auth route itself was not changed.
- Corrected in QA-only test commit `4cb14251411b24ab87953b756b73663414dd3e75`.
- Deployment `dpl_B4GhA2xRar5zbgPhErjeWU4CfByL` finished **READY** with **25 passing deterministic Node tests, zero failing**, TypeScript check, successful Next build, and preflight `ENTERPRISE_QA_ISOLATION_OK`.
- Branch-scoped URL/flags and publishable key use QA only. Secrets not committed.
- These deterministic tests use mock HTTP responses where stated and are **not** genuine authenticated E2E.

### Real HTTP checks using protected preview
After an authenticated, temporary Vercel share-access session, 15 live HTTP routes were checked against the QA branch alias. **14 PASS, 1 FAIL**:
- PASS: `/`, `/login`, `/pricing`, `/terms`, `/privacy`, `/robots.txt` -> HTTP 200.
- PASS: guest `/dashboard`, `/profile`, `/teams` -> HTTP 307 redirects.
- PASS: guest `/api/profile/export` -> HTTP 401.
- PASS: hostile-origin POST to `/api/teams/accept`, `/api/stripe/checkout`, `/api/support/tickets` -> HTTP 403.
- PASS: Stripe webhook without configured credentials -> HTTP 503 (expected fail-closed).
- **FAIL**: `/api/health` -> HTTP 503 instead of 200, reports `{"ok":false,"database":false}`.

The current branch preview service-side `SUPABASE_SECRET_KEY` returns **HTTP 401** from Supabase QA REST even when sent in **only** the `apikey` header, from a non-browser User-Agent. This is a true credential/authorization blocker, not solely an obsolete JWT header formatting issue. The sole distinct `sb_secret_` value in branch-scoped preview credentials (also present in an earlier finance QA branch) did not authenticate. Do **not** substitute a production key. A valid key created/retrieved in the QA project is needed via secure dashboard integration. Onboarding, RPCs, login/session and full enterprise E2E remain unverified.

### Payment/mail setup
- Stripe **TEST** account has two real, active QA products and monthly prices. Only nonsecret `STRIPE_TEST_STARTER_PRICE_ID`, `STRIPE_TEST_PRO_PRICE_ID`, and `STRIPE_TEST_APP_URL` were configured on the QA preview branch. No Stripe key or webhook secret is installed, and no checkout or real payment was attempted.
- Stripe TEST has no webhook endpoint; do not create a live-traffic endpoint on an SSO-protected preview without a test-only key and functioning callback.
- Resend has no verified sender domain. Mail delivery remains OFF; invitation deduplication tested at SQL transaction level.

### Reproducible E2E harness and outstanding work
- `scripts/enterprise-qa-http-e2e.mjs`: 14 guarded HTTP checks, explicit QA hostname whitelist; fail-closed if health is not ready.
- `tests/enterprise-qa-http-e2e.test.mjs`: mock-based tests of the harness (not live HTTP).
- `scripts/enterprise-qa-browser-e2e.mjs`: opt-in real Chromium/Firefox/WebKit check, desktop/mobile, network restrictions, JavaScript error detection. **Created; not yet executed against the protected preview.**
- `.github/workflows/enterprise-qa-e2e.yml`: manual-only CI. GitHub Actions hosted runners remain unavailable for the private repo. It does not auto-run or deploy.
- Vercel SSO was preserved. A temporary share URL used for HTTP testing was revoked. No production aliases, data, Stripe Live configuration, or source branch outside the QA PR were changed.

## Ciclo adicional E2E · 16 octubre 2026 · comprobado

- **Supabase QA público, HTTP real:** `GET /auth/v1/health` → **200**; `GET /rest/v1/profiles` → **401** (`42501`); `POST /rest/v1/rpc/accept_company_invitation` sin sesión → **401** (`42501`); `GET /rest/v1/levels` sin sesión → **401** (`42501`, observación pendiente de contrastar con la política del catálogo). Estos resultados muestran controles de acceso anon, **no demuestran aislamiento entre dos sesiones autenticadas**.
- **Fixture Auth protegido:** la herramienta denegó el intento de preparar credenciales/usuarios ficticios. No se ejecutó ni se eludió el bloqueo; consulta posterior confirmó **cero usuarios `qa-%@codezero.example.test`**.
- **Nuevo código** en `scripts/enterprise-qa-auth-probes.mjs` y `tests/enterprise-qa-auth-probes.test.mjs` con guard del ref Supabase QA y tests negativos que detectan exposición de RPC o perfiles. `scripts/enterprise-qa-build.mjs` agrupa test gates, typecheck y Next.js build para respetar límite de 256 caracteres del buildCommand de Vercel.
- **Preview verificada nueva:** deployment `dpl_EBz7h1hcQ98Dw7bieSFUjkJdWVqN`, SHA `7ac7c83d45a3ac0ae670d317831950215d2f9de5`, **READY**, 27 tests automáticos Node que se observaron como PASS y cero FAIL, compile y typecheck completados. Son pruebas automáticas deterministas/mock, no E2E de navegador autenticado.
- **Health real tras nueva preview:** `GET /api/health` continúa en **503** (`database:false`); `GET /login` responde **200**. La credencial privilegiada QA sigue bloqueando operaciones server-side y necesita intervención segura fuera de Git/Notion (ver [issue #130](https://github.com/Garciloga/codezero/issues/130)).
- **Matriz mínima explícita:** [35 escenarios E2E por 10 frentes + transversales](https://github.com/Garciloga/codezero/blob/qa/enterprise-integrated-20261016/docs/enterprise-e2e-coverage-20261016.md). Estado: **0/35 completos certificados**. Es la línea base de aceptación propuesta, no el universo total de regresión.
- No se modificó producción, PR #76, Stripe Live, ni se ejecutaron altas de prueba persistentes. La rama de QA sigue sin autodespliegues y PR #129 permanece Draft.


## Evidencia de navegador real — Chromium · 16/oct/2026

**Nuevo avance:** se ejecutó Playwright **1.62.1 / Chromium headless** desde un Vercel Sandbox aislado, con acceso temporal autorizado a la preview protegida. Se instaló Chromium y sus dependencias únicamente dentro del sandbox efímero. Se volvió a ejecutar el script del repositorio `scripts/enterprise-qa-browser-e2e.mjs` con resolución de import Playwright adaptada a la carpeta de test (sin alterar la lógica).

**Resultado real: 15 PASS / 1 FAIL**, frente a la aplicación desplegada en alias QA (build SHA `7ac7c83d45a3ac0ae670d317831950215d2f9de5`):
1. SSO temporal QA en Chromium: PASS, HTTP 200.
2. Páginas con encabezado visible `h1`: `/`, `/login`, `/pricing`, `/terms`, `/privacy`, `/companies`, `/programas`, `/contact`: 8 PASS.
3. CTA `Empezar gratis` navega a `/login?modo=registro`: PASS.
4. Viewport móvil **390 × 844**: PASS, ancho de documento = 390px, sin desbordamiento horizontal.
5. Invitado: `/dashboard`, `/profile`, `/teams` redirigen a `/login`: 3 PASS.
6. Errores JavaScript sin controlar durante los recorridos: **0**, PASS.
7. **FAIL**: `GET /api/health` → HTTP **503**, `database:false` (bloqueo P0 [#130](https://github.com/Garciloga/codezero/issues/130)).

La restricción de red a los hosts de la propia QA y Supabase QA, más el bloqueo adicional de recursos externos no autorizados en el script, registró **0 hosts externos bloqueados** para ese recorrido. La protección SSO de Vercel permanece habilitada. No se usaron usuarios ficticios persistentes, ni credenciales de producción, ni Stripe Live.

**Reproducibilidad en PR #129:** `scripts/enterprise-qa-browser-e2e.mjs` ahora soporta un enlace temporal de acceso `QA_SHARE_URL` validado estrictamente contra el alias QA, además de `VERCEL_AUTOMATION_BYPASS_SECRET` cuando el operador tenga un bypass autorizado. Se añadió `tests/enterprise-qa-browser-access.test.mjs` para impedir que enlaces de otras URLs, HTTP, consultas extra o rutas arbitrarias puedan emplearse. Nunca imprimir enlaces temporales ni guardarlos en Git/Notion.

**Limitaciones explícitas:** las comprobaciones son navegación real de visitante y no cubren login por correo/password, cookies Supabase Auth de un usuario real, operaciones empresariales con roles, exportaciones autenticadas, pagos, webhooks o email. Las 35 E2E de la matriz siguen **0/35 certificadas**. Firefox se descargó, pero la sesión temporal terminó antes de ejecutar Firefox; **no atribuirle resultado**. GitHub Actions sigue sin ejecutar pasos de runner (job 0 steps); intentos de recuperar logs históricos no devolvieron logs, así que la causa exacta del fallo de runners sigue sin verificarse.

## Continuación E2E pública y accesibilidad — 16 oct 2026, siguiente ciclo

**Aplicación probada:** preview QA protegida de Vercel, deployment READY `dpl_EQuaNjodzG88Knmc8pBdu4dnMdAb` (SHA `2d33511e7489c2ff01ddbb4e2e18bfd2654aa79d`). Nuevos commits de scripts/documentación son únicamente de la rama QA y **no se atribuyen al deployment anterior**.

- **Metadatos SEO públicos con Chromium y navegador real:** 8/8 rutas (`/`, `/login`, `/pricing`, `/terms`, `/privacy`, `/companies`, `/programas`, `/contact`) devolvieron HTTP 200, `h1` visible, título, descripción, canonical correcta y datos OpenGraph/Twitter correctos.
- **Móvil:** 4 rutas × 4 anchuras (320, 360, 390, 412px) = **16/16 comprobaciones** con HTTP 200 y sin desbordamiento horizontal.
- **A11y:** axe-core 4.11.1, reglas automáticas WCAG 2.0/2.1 A y AA: **cero infracciones detectadas** en `/`, `/login`, `/pricing`, `/companies` a 390px y `/companies` en escritorio. Esto **no demuestra accesibilidad completa** ni sustituye lector de pantalla/manual.
- **Demo:** en `/companies`, los 3 botones `Competencias`, `Organigrama`, `Antes y después` seleccionaron sus estados `aria-pressed=true` mediante clic real y respondieron a **Enter con enfoque de teclado** a 390px. El formulario de consulta, rellenado con datos ficticios, navegó por GET a `/contact`, sin envío de mensajes/correo, sin escritura de datos empresariales ni cobro.
- **Infra:** SSO nunca se apagó, no se usaron claves de producción; enlace temporal Vercel revocado tras las pruebas (0 enlaces temporales activos).

**Límite reconocido:** el runner E2E consolidado `scripts/enterprise-qa-public-acceptance.mjs` se añadió y se separó en modalidades `metadata`, `demo`, `mobile`, pero su ejecución encadenada no fue estable en la VM efímera: Chromium se cerró inesperadamente después de varias navegaciones. Las comprobaciones **directas independientes** arriba sí quedaron verificadas. La nueva suite completa y su flujo GitHub Actions **no están aprobados por ejecución remota**; hay que estabilizar el runner. No se invocaron pagos ni Auth de cuentas reales.

**Gate global todavía bloqueado:** `GET /api/health` sigue en HTTP **503**, `database:false`, por la credencial privilegiada Supabase QA que respondió 401 (Issue [#130](https://github.com/Garciloga/codezero/issues/130)). Así que el inventario permanece **0/35 E2E empresariales certificados**, aunque **PUB-01, PUB-02, PUB-03** tienen cobertura pública funcional real favorable. No modificar el criterio de aceptación para maquillar el porcentaje. Matriz: [docs/enterprise-e2e-coverage-20261016.md](https://github.com/Garciloga/codezero/blob/qa/enterprise-integrated-20261016/docs/enterprise-e2e-coverage-20261016.md).

## Último diagnóstico de credencial y preflight seguro — 16 de octubre, tarde

**Bloqueo P0 #130 acotado al gateway, no a SQL/RLS.** Se consultaron los `edge_logs` del proyecto Supabase QA para peticiones `/rest/v1/levels` con HTTP 401, recogiendo **solo** errores y sin imprimir cabeceras, hashes ni valores de credenciales. El gateway devuelve:
- `response.headers.sb_error_code = UNAUTHORIZED_INVALID_API_KEY`.
- `request.sb.apikey.apikey.error = bad_length`.
- `request.sb.apikey.authorization.error = bad_length`.
- Diagnóstico: “Double check your API key”.

Consulta SQL sin efectos secundarios confirmó que `service_role` tiene SELECT en `public.levels`, USAGE en schema `public` y `rolbypassrls=true`, mientras `anon` no tiene permiso SELECT. Por tanto **no corregir** añadiendo grants ni apagando RLS: hay una variable de servidor cifrada **malformada o truncada** en el despliegue de la rama QA.

Se creó `scripts/enterprise-qa-server-key-check.mjs` con prueba HEAD read-only a `https://lfbviwinvgcydgcpfezp.supabase.co/rest/v1/levels?select=id`, autorizada únicamente para el ref y las banderas QA, y devuelve categorías y códigos HTTP, **nunca** el valor de una clave, datos ni cabeceras. Prueba específica `tests/enterprise-qa-server-key-check.test.mjs` valida el rechazo de producción, claves ausentes, fallos de red y errores 401 de pasarela mediante mocks, sin tráfico fuera de QA. Los tests se añadieron al orquestador de compilación de preview. No se añadió una credencial real al repositorio o GitHub Actions.

**Pendiente de intervención legítima y acotada:** el conector Supabase disponible puede listar publishable keys pero **no recuperar/provisionar server secret**. El titular debe utilizar **Supabase QA → Settings → API Keys** para obtener/crear una clave de servidor vigente e ingresarla en la variable cifrada **SUPABASE_SECRET_KEY** para la rama de Vercel **qa/enterprise-integrated-20261016** (solo Preview). Nunca pegarla en chat, Git o Notion. Una vez actualizada, desplegar manualmente y comprobar 200 en el preflight y `/api/health`; recién entonces reanudar autenticación empresarial E2E.

**Criterio de aceptación sin cambio:** cero de 35 E2E integrales certificados. La cobertura funcional pública previa permanece válida en el SHA probado, pero no resuelve las dependencias del backend autenticado.

## Tres navegadores reales: Chromium, Firefox, WebKit — 16/oct/2026

**Evidencia nueva, de aplicación real (sin mocks):** la preview protegida con Vercel SSO fue probada mediante Playwright 1.62.1 desde un Vercel Sandbox separado contra el despliegue que seguía **READY**, SHA `3dfd566e0b68b511e21bff1a4dd967431d4dd9cf`. Para cada motor se corrieron 13 comprobaciones iniciales y, después de crear y verificar el runner versionado `scripts/enterprise-qa-cross-browser-e2e.mjs`, **14/14** en el **mismo motor**:
- Chromium: **14/14 PASS**.
- Firefox: **14/14 PASS**.
- WebKit (motor de Safari): **14/14 PASS**.
- Total: **42/42 comprobaciones de visitantes** del runner versionado, **0 FAIL**.
- Cada motor verificó acceso autorizado a la preview, HTTP 200 y `h1` visible en seis páginas (`/`, `/login`, `/pricing`, `/companies`, `/programas`, `/contact`), sin scroll horizontal con viewport **390×844**.
- También verificó la CTA de registro, los tres botones de la demo empresarial accesibles con foco de teclado + tecla Enter y `aria-pressed=true`, redirección a login de las tres páginas privadas (`/dashboard`, `/profile`, `/teams`), sin excepciones JavaScript ni tráfico a orígenes ajenos autorizados.

**Código y verificación del runner:** se agregaron `scripts/enterprise-qa-cross-browser-e2e.mjs` y `tests/enterprise-qa-cross-browser.test.mjs`. **4/4 tests Node PASS**, ejecutados en el mismo sandbox, sobre validación del host, SSO, motores permitidos y rechazo de producción. La compilación de QA y el workflow manual incluyen estos tests; el workflow cuenta con nuevo interruptor `run_cross_browser` **apagado por defecto** para instalar los tres motores y ejecutarlos solo tras autorización y disponibilidad del secreto temporal de SSO. **No se ejecutó GitHub Actions** por su bloqueo de cuota.

**Alcance y límites:** la prueba es navegador real de **visitante**, no un login Supabase Auth como usuario real. El control de base de datos `/api/health` está expresamente fuera de las 42 comprobaciones y permanece en 503 por la clave P0 [#130](https://github.com/Garciloga/codezero/issues/130). No marcar **X-04** ni **PUB-03** como E2E empresarial completo; todavía faltan el gate del sistema, autenticación, permisos tenant y demás criterios de la matriz **0/35 certificados**. No se implementaron ni tocaron Stripe, emails, tablas o producción.

**Gobernanza:** solo cambios en la rama Draft del PR #129. El código nuevo no se desplegó ni se ejecutó en producción; el resultado de navegador corresponde a SHA `3dfd566`, no al SHA posterior del PR.
