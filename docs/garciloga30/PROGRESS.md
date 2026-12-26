# Garciloga 360° · Progreso (Prompt 1)

Rama: `ccr-47f73d23-83o9fx` (sobre `main` @ `2532f81`). Sin despliegue, sin producción, sin Stripe.

| # | Módulo | Avance verificado | Restante principal |
|---|---|---|---|
| 1 | Studio | 92 % | E2E (actividades del catálogo de práctica enlazadas en lecciones) |
| 6 | Knowledge Hub | 90 % | E2E (categorías jerárquicas y vínculo con playbooks ya implementados) |
| 8 | Partner Academy | 90 % | QA real (invitación por correo al portal y reporte por cohorte ya implementados) |
| 9 | AI Readiness | 85 % | QA real; recomendación ya calculada por puesto y diagnóstico |
| 11 | Launchpad | 90 % | QA real (autoasignación por puesto ya implementada en `eco.daily`) |
| 12 | Pulse | 90 % | E2E (recordatorio en app, push vía bandeja y correo opcional implementados) |
| 15 | Academy Live | 90 % | E2E (evaluación posterior solo para asistentes y calendario unificado implementados) |
| 26 | Language Pro | 80 % | Evaluación de pronunciación pendiente (micrófono bloqueado por Permissions-Policy y sin servicio comprobado); lectura en voz alta con la voz del dispositivo ya disponible |
| 27 | Offline | 75 % | QA en dispositivo; copia cifrada AES-GCM ya activa en web y en las WebView de Android/iOS |
| 28 | Guilds | 90 % | Aplicar en QA la migración de comunidades de la red (búsqueda en hilos ya implementada) |

Global ponderado: **90 %**. Ningún módulo llega al 100 %: falta QA en Supabase real, E2E autenticado, revisión visual 320–412 px y móvil nativo (ver RELEASE_GATES.md).

Verificado en esta sesión: `tsc --noEmit` ✔ · `next build` ✔ · `npm test` 1176/1176 ✔ · `npm run test:database` ✔ (incluye `learning-ecosystem-db-check`, 19 comprobaciones de aislamiento, permisos y flujos).

Conciliación: no hay PR abiertos que toquen `eco_*`. `workshops`, `organization_playbooks`, `organization_academies` y `/community` siguen intactos; su unificación con la capa `eco_*` queda para los prompts siguientes.

Sesión 2: migración `20261026100000_learning_ecosystem_automation.sql` (trabajo `eco.daily` cada hora: Pulse, Live 24 h, revisiones vencidas, Launchpad automático), `lib/eco/offline-vault.ts` (copia offline cifrada ligada a la organización), nivel MCER orientativo y recomendación de AI Readiness.
Sesión 3: migración `20261026110000_learning_ecosystem_assets.sql` (bucket privado `eco-assets`, PDF sin contenido activo e imágenes re-codificadas a WebP, entrega autorizada con CSP sandbox), editor enriquecido seguro (`lib/eco/rich-text.ts`, sin HTML crudo) con vista previa, color de marca por academia/portal aplicado solo a bordes para no romper contraste.
Sesión 4: migración `20261026120000_learning_ecosystem_credentials.sql`: un curso de Studio vincula una credencial interna existente (B3.5); completarlo vuelve elegible a la persona y una persona gestora con alcance la otorga mediante `award_internal_credential` (sin autootorgamiento ni acreditación offline).

## QA Supabase (`garciloga-qa`, 24-oct-2026, autorizado por el propietario)

- Aplicadas: `20261026090000` (en dos partes: esquema y funciones), `20261026100000` (sin la fila `eco.daily` en `ops_schedules` hasta que el código con su manejador esté desplegado en QA, para no acumular trabajos sin consumidor) y `20261026120000`.
- `20261026110000_learning_ecosystem_assets.sql` y `20261026130000_learning_ecosystem_partner_invites.sql`: aplicadas por el propietario desde el SQL Editor con `docs/garciloga30/qa/apply-pending-qa.sql` (no quedan registradas en `supabase_migrations.schema_migrations`; las otras cuatro sí).
- Verificado tras aplicarlas: 18 tablas `eco_*`, todas con RLS; bucket `eco-assets` privado.
- Segunda prueba de humo revertida (sin residuos, comprobado) usando las funciones reales de QA, incluido el límite de asientos de QA (`qa_organization_seat_limits`): archivo visible para la persona interna y oculto a otra empresa; ruta de otra organización rechazada; credencial rechazada antes de completar y otorgada después; invitación real con `create_company_invitation`, aplicada una sola vez, la persona queda como `partner` y ve solo su portal.
- Verificado: 16 tablas `eco_*` con RLS activo.
- Prueba de humo en Postgres real dentro de una transacción revertida (sin datos residuales, comprobado): flags por plan, jerarquía Studio, progreso offline idempotente, curso completado, revisión editorial sin autoaprobación, versiones (4), aislamiento por RLS como `authenticated` (partner fuera de su portal = 0; partner con portal = 1; otra empresa = 0; persona interna = 3) y `eco_daily()`.
Sesión 5: migración `20261026130000_learning_ecosystem_partner_invites.sql`: invitar partners por correo a un portal reutilizando `create_company_invitation` y su envío; al aceptar, `eco_apply_portal_invites` (idempotente, en `eco.daily` y al abrir el portal) marca partner y agrega al portal/cohorte.

## Preview QA (24-oct-2026, autorizada por el propietario)

- Despliegue de preview `dpl_3QM52BeW3k75qSre8evwH47pqW2k` (commit `cec2966`), alias `codezero-git-ccr-47f73d23-83o9fx-codezerov1.vercel.app`, protegido por Vercel. No es producción.
- Variables solo para la rama `ccr-47f73d23-83o9fx` (Preview): URL y clave publicable de `garciloga-qa`, `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_SANDBOX_PROJECT_REF=lfbviwinvgcydgcpfezp`, `GARCILOGA_ECOSYSTEM=1`.
- **Falta `SUPABASE_SECRET_KEY` de QA** (el propietario decidió seguir sin ella): `/api/health` responde 503 `database:false`, así que no hay E2E con sesión todavía.
- Comprobado sin sesión: la navegación expone `ecosystem:true`; `/teams/<org>/eco` redirige a `/login`; `/api/teams/eco/sync` y `/api/teams/eco/assets` responden 404 sin filtrar datos.
- Revisión de diseño local `npm run test:eco-mobile`: componentes reales del ecosistema con el CSS del sitio a 320/360/390/412 px en claro y oscuro, sin desplazamiento horizontal ni objetivos táctiles <44 px (8/8 vistas).

Sesión 6: migración `20261026140000_learning_ecosystem_public_guilds.sql`: comunidades públicas de la red (solo owner/admin las publica), visibles para personas empleadas de organizaciones con Guilds; nunca para partners; autores externos anónimos (`author_org`); moderación en la organización dueña; vista `/teams/<org>/eco/network/<id>`. Pendiente aplicarla en QA (`docs/garciloga30/qa/apply-public-guilds-qa.sql`).
E2E autenticado: el propietario decidió omitirlo (sin `SUPABASE_SECRET_KEY` en la preview). `eco.daily` no se da de alta en `ops_schedules` de QA hasta que haya un ejecutor con el código desplegado (los cron de Vercel solo corren en producción).
Sesión 7: Language Pro lee los ejercicios en voz alta con Web Speech API del dispositivo (sin costo ni servicio externo, 3 velocidades). No se graba ni se evalúa la voz.
Sesión 8: migración `20261026150000_learning_ecosystem_pulse_live.sql` (correo opcional de Pulse por la cola común; `eco_daily(p_now,p_sender,p_app_url)`; evaluación de Live solo con asistencia). Knowledge: categorías jerárquicas y procesos (playbooks) relacionados. Studio: actividades del catálogo de práctica en lecciones. Partner offline verificado en BD. Pendiente en QA: `docs/garciloga30/qa/apply-pending-qa-2.sql` (140000 + 150000).
