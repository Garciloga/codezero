# Garciloga · P0 comercial, experiencia y seguridad · 27/10/2026

**Estado:** implementación inicial en rama aislada; no fusionada, no desplegada, sin Stripe Live ni cambios remotos en Supabase.

## Alcance aprobado y fuentes

| P0 | Necesidad | Entregable actual | Pendiente para cierre |
| --- | --- | --- | --- |
| P0-01 | Descuentos privados individuales/empresariales 5,10,…80% antes de pagar | `lib/p0/commercial-policy.mjs` valida grant, alcance, vigencia, redenciones y cupón Stripe de una factura | Backoffice owner, tabla RLS, checkout test, consumo webhook idempotente, auditoría |
| P0-02 | Starter solo un capítulo de Prisma con dashboard excelente PC/Android | `lib/p0/starter-prisma.mjs`: visibilidad por plan, progreso por etapas sin inventar evidencia | Enlace al PR #262 (Detroid), UI, datos reales, control API/RLS, QA Android |
| P0-03 | Upgrade mitad de ciclo con crédito por saldo no usado | `lib/p0/upgrade-proration.mjs`: intent de previsualización, bloqueo de incompatibles, add-ons intactos | Preview real de Stripe Test + consentimiento, cambio idempotente y webhook |
| P0-04 | Tickets con autor, fecha/hora y plan | Vista de operador `app/admin/support/page.tsx` y `[id]/page.tsx`: nombre/correo/ID, created_at, **plan actual** | Plan histórico inmutable al crear ticket mediante extensión revisada de `mutate_support_ticket`; QA y backoffice |
| P0-05 | Asignación empresarial de un único puesto: solo tareas/decisiones/resultados de ese puesto | `lib/p0/position-scope.mjs`: política de filtrado fail-closed | Enforzar en lecturas/escrituras servidor + RLS, endpoints de Prisma, E2E y revocación |

## Decisiones de producto y seguridad

1. **Control de descuentos:** autoriza owner, alcance user o team, plan, porcentaje, periodo de validez y posible límite de redenciones. Nunca aceptar porcentajes, códigos o empresas arbitrarios del checkout. Un descuento individual prima sobre uno de equipo, sin acumulación. Política inicial conservadora: cupón `once` (primera factura); descuentos recurrentes requieren nueva aprobación de producto y QA. El equipo debe ser probado por membresía activa en DB. Stripe debe verificar id, vigencia, `percent_off` y duración.
2. **Suscripciones:** cambio inicial solo Starter→Pro, misma moneda e intervalo y único item base. Stripe Invoice Preview es fuente de verdad para el crédito; mantener `proration_date` consistente en preview/ejecución. Bloquear invoices impagas, pending update, SCA pendiente y efectos ambiguos; conservar add-ons; no activar automáticamente sin una confirmación.
3. **Prisma:** nombre público Garciloga Prisma, nombre interno Detroid. Reusar el motor de PR #262; no duplicarlo. Starter ve un capítulo publicado seleccionado, no métricas ficticias ni contenido bloqueado vía API. Gráficos basados en intentos reales; simulaciones no certifican por sí solas.
4. **Soporte:** `support_tickets` ya registra `user_id` y `created_at`; la vista de operador enriquecida muestra **plan actual**, no lo presenta como plan de creación. Para cumplir el histórico, la RPC atómica deberá escribir `plan_at_creation` a partir del perfil de DB con sello temporal, sin confiar en form ni metadata cliente.
5. **Puestos:** un `positionKey` debe permanecer asociado a una asignación autorizada usuario-empresa. Toda consulta, escritura y exportación debe filtrar por puesto en servidor y RLS, no solo UI. Sin asignación activa: acceso denegado. Managers pueden ver únicamente personas de su organización según privilegios.
6. **Auditoría:** conservar quién activó/revocó grants, en qué momento y por qué, preservar IDs de transacciones y registrar cada cambio de plan y puesto.

## Integración y no-empalme

- Base: `main` SHA `0f99ac02f44683f386f011ec92c0a5c0e815c876`.
- Rama exclusiva: `feat/p0-commercial-experience-20261027`, aislada de la rama `detroid`.
- PR #262 permanece DRAFT. No modificar sus archivos ni fusionarlo; integrar posteriormente a través de adaptadores con contrato de acceso, una vez reconciliado por frente 6.
- No cambiar `main`, Stripe real, Supabase remoto ni APK Android.
- Evitar redefinir precios de plan. No aumentar precio ni alterar contratos actuales por estos cinco requisitos.

## Gates obligatorios para pasar de P0 a despliegue

- [x] Políticas puras y prueba local Node (9/9 PASS; ver `tests/p0-commercial-policy.test.mjs`).
- [ ] Verificar mismos tests contra SHA y CI de GitHub.
- [ ] `npm run typecheck`, `npm test`, `npm run build` y QA visual PC/Android.
- [ ] SQL local, aislamiento multiempresa RLS y pruebas de acceso directo/revocación.
- [ ] Stripe Test: nuevos descuentos, expiración, prorrateo exacto, invoice, 3DS, webhooks idempotentes.
- [ ] Operador: plan histórico capturado al emitir, identidad y privacidad validada.
- [ ] Integración real de Prisma/Detroid y verificaciones end-to-end.
- [ ] Aprobación de salida independiente; ningún cambio de cobranza en live sin pruebas.

## Notion P0

- [P0-01 Descuentos](https://app.notion.com/p/40752732bf9481d4a12ad6dc1bb7866b)
- [P0-02 Starter/Prisma](https://app.notion.com/p/40752732bf9481a4a9bbeabc165398eb)
- [P0-03 Upgrade](https://app.notion.com/p/40752732bf94816aac34c3a8d2127254)
- [P0-04 Tickets](https://app.notion.com/p/40752732bf9481f1a8ccde8a184da933)
- [P0-05 Aislamiento por puesto](https://app.notion.com/p/40752732bf9481d59a09c0a445326a82)

**Sin evidencia de features listas en producción:** cinco en curso, cero concluidas con todas las puertas de QA. El avance separado de Prisma/Detroid no cambia por esta rama.


## Avance de desarrollo adicional — mismo PR #274

**Código nuevo o ampliado:** 
- `app/admin/p0-discounts/page.tsx` + `discount-editor.tsx`: pantalla exclusiva del owner en sandbox para crear/revocar autorizaciones test por persona/equipo.
- `app/api/admin/p0-discounts/route.ts`: API sandbox con `requireOwner`, origen confiable, límites de tasa, comprobación de cupón `once` mediante clave `sk_test_` dedicada y RPC transaccional.
- `app/api/p0/discount-preview/route.ts`: preview de elegibilidad para el comprador autenticado, solo lectura, sin cupón ni datos de terceros; calcula desde pertenencias activas servidor.
- `lib/p0/discount-authoring.mjs`: valida autorización, porcentaje 5..80, destinatario, vigencia, límite de redenciones e idempotencia básica.
- `supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql`: *sin ejecutar*. Grant privado, eventos de auditoría, RPCs `p0_discount_grant_create/revoke` (ambas solo service role) y trigger de `support_tickets.plan_at_creation` inmutable, con conservación del histórico antiguo como NULL.
- `app/admin/support/page.tsx` y `[id]/page.tsx`: lectura opcional del plan histórico si `GARCILOGA_P0_TICKET_HISTORY=1`, claramente separado del plan vigente.
- `lib/p0/assigned-position-access.mjs`, `app/api/positions/route.ts` y `app/positions/page.tsx`: bloqueo por membresía y puesto asignado, fail-closed en API y pantalla cuando `GARCILOGA_P0_POSITION_LOCK=1` **y** `CODEZERO_ENVIRONMENT=sandbox`. No es sustituto de RPC/RLS.
- `tests/p0-assigned-position-access.test.mjs`, `tests/p0-discount-authoring.test.mjs`.

**Evidencia local de pruebas puras:** `node --test tests/p0-*.test.mjs`: 16/16 PASS en copia aislada de `lib/p0` y sus tests. Se debe repetir usando checkout del SHA del PR. No se ejecutó TypeScript/build ni QA de navegador/Android. Los runs GitHub Actions 40628153288 (CI), 40628153272 (Security) y 40628153266 (Release evidence) aparecen FAILURE pero los steps consultados están vacíos; no se puede inferir la causa ni atribuirles un bug de código sin logs.

**Flags de integración QA (NO activar en producción):**
- `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_SANDBOX_PROJECT_REF` correctamente aislado.
- `GARCILOGA_P0_DISCOUNT_OWNER=1` para el backoffice privado (necesita SQL draft validado e instalado solo en base local/QA).
- `GARCILOGA_P0_DISCOUNT_PREVIEW=1` para consulta privada de elegibilidad (sin Checkout).
- `GARCILOGA_P0_TICKET_HISTORY=1` **solo después** de aplicar el esquema de snapshots a QA; sin ello se muestra solo plan actual.
- `GARCILOGA_P0_POSITION_LOCK=1` para página/API de puestos en sandbox; requiere pruebas de permiso y bloqueo en RPC/RLS.
- `GARCILOGA_STRIPE_TEST_SECRET_KEY` dedicada, prefijo `sk_test_`; **nunca** usar `STRIPE_SECRET_KEY` live para este endpoint.

**Estado de transferencia:** ninguno de los cinco P0 cumple todavía todas las puertas para Zona de abordaje. Los controladores y políticas nuevos son candidatos a QA; falta validar entorno real, activar flags únicamente en QA, certificar RLS/Stripe Test y reconciliar PR #262. Sin integración de cobro o despliegue.


## Continuación · Cotización real de prueba, cierre de bypass y Prisma Starter visual

**Nuevo código en PR #274:**

- `lib/p0/stripe-upgrade-quote.mjs` + `tests/p0-stripe-upgrade-quote.test.mjs`: construir una consulta `invoices.createPreview` de Stripe sin mutación, con verificación de cliente/suscripción, línea base, precio y periodo; extracto de crédito/cargo del preview, sin inventar valores.
- `app/api/p0/upgrade-preview/route.ts`: GET autenticado, sandbox exacto, `sk_test_` dedicado, tarifas Test vigentes, plan Starter en DB, verificación de última factura pagada y ausencia de facturas abiertas. NUNCA usar Stripe Live. No existe POST de cambio de plan.
- `app/p0/upgrade/page.tsx` y `upgrade-quote-client.tsx`: UX responsive PC/Android de simulación de prorrateo; leer cifras de Stripe Test y declarar que no modifica la suscripción.
- `lib/p0/position-lock-server.ts`: reutiliza `workspaceSandboxEnabled`; el flag no puede activar el P0 sobre una base de producción.
- `app/api/role-training/route.ts` y `app/role-training/page.tsx`: bloquean o redirigen práctica heredada de posición incompatible en sandbox.
- `app/positions/page.tsx` y `app/api/positions/route.ts`: deniegan saltarse la asignación empresarial omitiendo `organization_id`; el servidor reconsulta membresía activa. La base de datos/RLS sigue siendo la autoridad pendiente.
- `app/components/p0/prisma-starter-dashboard.tsx` y CSS module: interfaz de Starter con progreso, decisiones, evidencias, competencias y capítulos bloqueados sin exponer títulos de capítulos restringidos. Contenido exclusivamente provisto por props verificadas, sin datos ficticios. Aún sin integrarse a Detroid #262.

**Pruebas de políticas actualizadas:** tras migrar el flag de posición al guard de sandbox central, `node --test tests/p0-*.test.mjs` en la copia local aislada: **19/19 PASS**. Esto no demuestra React, SQL, TypeScript, Stripe ni End-to-End. CI actual del SHA `51363154dae661f91e550434bce642b3521bba48` informa fallas inmediatas de CodeZero CI, Security y Release evidence; las respuestas de GitHub no incluyen pasos de ejecución ni logs disponibles, por lo que no es posible atribuir causa. Bloqueante para certificación hasta obtener ejecución verificable.

**Puertas específicas para Zona de abordaje** (todas deben cerrarse con evidencia por SHA):
- [ ] Ejecutar `npm run typecheck`, `npm test`, `npm run build` desde el checkout completo de GitHub.
- [ ] Validar SQL draft contra esquema real (principalmente `mutate_support_ticket`, RLS `profiles/organization_memberships`, audit trail y permisos service_role) en base local.
- [ ] Configurar pruebas Stripe test sin contaminar perfiles ni precios Live, validar descuento real de una sola factura y manejo transaccional de redenciones.
- [ ] Confirmación explícita y aplicación idempotente de upgrade con preview estable y conciliación de webhooks; no activar con solo cotización.
- [ ] Revisar privacidad multiempresa y todos los endpoints, exportaciones y rutas de prácticas profesionales.
- [ ] Integrar datos reales de Prisma Detroid PR #262 y certificar UI responsive en PC y Android.
- [ ] GitHub CI y revisión de seguridad con resultados PASS; aprobación final de embarque.

**Zona de abordaje: 0/5 P0 declarados listos.** Código candidato en PR #274, borrador. La zona de abordaje no equivale a producción.


## Continuación · Calidad de compilación y certificación P0

**Hallazgo GitHub Actions (evidencia observable):** el run de CodeZero CI `40631919234` concluyó en aproximadamente 4 segundos. Sus cuatro jobs `ubuntu-latest` registran `runner_name=""` y `steps=[]`. Los flujos Security y Release Evidence también fallan; **no se ejecutó una comprobación técnica suficiente para afirmar que TypeScript, tests, SQL o build fallaron**. Estado: CI externo **BLOCKED / investigar runner, políticas de Actions y límites de facturación**. No especular sobre la causa hasta ver el motivo desde GitHub Actions.

**Corrección SQL DRAFT:** las dos RPCs `p0_discount_grant_create` y `p0_discount_grant_revoke` tenían delimitadores `as $` / `$;` inválidos; reparados a `as $$` / `$$;`. Se fortaleció validación de argumentos null. NO se aplicó el SQL a base remota. Una inspección directa confirmó dos aperturas de función, tres cierres válidos en total (incluyendo trigger preexistente), RLS en grants y eventos, historial inmutable y auditoría.

**Contratos TypeScript estrictos para módulos ESM:** se añadieron `.d.mts` de `assigned-position-access`, `commercial-policy`, `discount-authoring` y `stripe-upgrade-quote`. Evitan inferencia implícita de módulos MJS al importarlos desde TypeScript con `allowJs=false`. **No sustituyen un typecheck del repositorio**.

**Nuevas pruebas estructurales SQL:** `tests/p0-sql-draft-structure.test.mjs` contiene cinco casos que comprueban borrador no promovido, delimitadores, RLS y grants, snapshot inmutable e idempotencia. Las mismas cinco comprobaciones se verificaron directamente contra el texto del SQL del último SHA, con **5/5 conformes**. No equivale a ejecutar SQL en PostgreSQL.

**Verificador reproducible de preparación:** `scripts/p0-readiness-check.mjs` emite JSON `protocol: garciloga-p0-qa-v1`, SHA, rama, PASS/FAIL/BLOCKED, validación de aislamiento de archivos, pruebas Node y, con `--full`, typecheck + Next build. El modo full rehúsa compilar si hay archivos `.env` locales que Next podría cargar y neutraliza credenciales heredadas. No habilita Stripe Live, migraciones ni despliegues.

**Conteo honesto:** 19 pruebas de políticas Node previas PASS en copia local aislada; 5 verificaciones del SQL revisadas sobre su contenido. Se debe correr `node scripts/p0-readiness-check.mjs --full` desde un checkout completo, de uso exclusivo QA, para certificar la batería integrada, antes de afirmar 24/24 del proyecto. El script mantiene `arrivalEligible=false` hasta revisión externa (RLS, Stripe Test, Detroid, PC/Android y CI).

**Estado:** Zona de abordaje 0/5 P0 completos; PR #274 mantiene DRAFT.


## Continuación · P0 puestos, QA real y puente Prisma (27/10)

- **Defecto de compilación corregido:** `app/positions/page.tsx` usaba `isUuid` sin importarlo.
- **Protección adicional por rol:** `lib/p0/position-evidence.mjs` y `.d.mts` filtran evidencias visibles por cuenta, organización y keys del puesto. `app/positions/page.tsx` entrega solo esa proyección a `CompetencyPanel`. `app/components/enterprise/competency-panel.tsx` oculta sugerencias genéricas y objetivos sin clasificación por puesto cuando `scopedPositionOnly` está activo. Se ocultaron enlaces alternativos que podían mostrar otro contenido fuera del puesto. Esta defensa UI no reemplaza RLS/RPC.
- **Descuentos para organizaciones activas:** SQL DRAFT incorpora FK de `p0_discount_grants.organization_id` a `organizations(id)` y valida `organizations.active=true` junto a membresía activa. El preview lector también consulta el estado de las organizaciones antes de proponer descuentos por equipo.
- **Preflight ejecutado contra metadata real de `garciloga-qa`:** `supabase/local_qa_drafts/p0_preflight.READ_ONLY.sql`. Solo consulta estructura (ningún dato de cliente ni cambio remoto). Existen tablas base de perfiles, organizaciones, tickets, catálogo, evidencias y prácticas. NO existen en QA: `p0_discount_grants`, `p0_discount_grant_events`, `plan_at_creation`, `p0_ticket_plan_at_creation`, `p0_discount_grant_create/revoke` ni `submit_position_practice`.
- **Migraciones históricas pendientes en QA:** también faltan `codezero_private.position_assessments`, `codezero_private.position_programs` y `position_level_passed`; se comprobaron sus definiciones en `supabase/migrations/20261008235031_position_curriculum.sql` y `20261009051500_position_programs.sql`. Las dos versiones no figuran en `supabase_migrations.schema_migrations` de QA. Se requiere reconciliar migraciones existentes en orden, no duplicar RPCs.
- **Puente editorial Prisma/Detroid:** `lib/p0/prisma-starter-view.mjs` + `.d.mts`, y `tests/p0-prisma-starter-view.test.mjs`; modelo Starter de un capítulo realmente publicado, progreso y revisión sólo desde hechos autorizados. El primer capítulo ejecutable confirmado del PR #262 es `account-in-risk@1`; los capítulos adicionales de `DETROID_STAGES` son editoriales, no todos jugables. Ver `docs/roadmap/P0_PRISMA_DETROID_BRIDGE_20261027.md`. Sin editar #262.
- **Pruebas Node puras en copia local:** 26/26 PASS para reglas y adaptadores (no incluye SQL estructural nuevo, TypeScript/build ni E2E); `scripts/p0-readiness-check.mjs` ahora incorpora pruebas de ámbito y vista Prisma. Ejecutar todo sobre checkout completo para certificación.
- **Decisión:** PR #274 continúa DRAFT, 0/5 P0 certificados en Zona de abordaje. No se ejecutaron cambios sobre producción, Stripe ni Supabase remoto.


## Continuación · Cierre de autoasignación corporativa (27/10)

**Evidencia nueva obtenida de Supabase QA (solo consultas a metadatos y definiciones):**

- `public.set_training_position(uuid,uuid,uuid,text)` ya existe; su cuerpo anterior permite un cambio de puesto propio para empresa si `p_actor=p_user`, aun cuando la organización debería controlar la posición. La función existente no concede EXECUTE directo a `anon` ni a `authenticated`; la posible vía es un endpoint de servicio que invoca la función por un usuario legítimo.
- `public.organization_memberships` tiene RLS activo; la autorización de responsables usa `codezero_private.organization_access`. Los roles de responsables utilizados por Garciloga son `owner`, `admin`, `manager`, `supervisor`. **No se alteró la función real ni sus permisos.**

**Código desarrollado en el PR #274:**

- `lib/p0/enterprise-action-policy.mjs` y tipos: el colaborador no puede enviar prácticas o emitir diplomas desde la ruta genérica; el responsable puede asignar puesto **a otro usuario**, nunca a sí mismo; el RPC existente debe seguir validando acceso a la persona objetivo. Test `tests/p0-enterprise-action-policy.test.mjs`.
- `app/api/role-training/route.ts`: aplica la política al servicio, bloquea envíos genéricos de empresa y autoasignaciones; no permite asignar prácticas heredadas que no tienen clasificación por posición a colaboradores. Para colaboradores, omitir `organization_id` no evita el guard de empresa.
- `app/api/positions/route.ts`, `app/positions/page.tsx`, `app/role-training/page.tsx`: detectar membresías activas de rol `learner`, aunque no tengan `learning_position_key` asignado, y evitar el bypass por una ruta personal. Si no hay puesto válido asignado, se deniega la vista empresarial en vez de ofrecer contenido general.
- `supabase/local_qa_drafts/p0_position_assignment_guard.DRAFT.sql`: **NO APLICADO**. Propone reforzar la función existente para denegar `p_actor=p_user` cuando `p_org` está presente, exigir gerente autorizado con membresía y organización activas, preservar elección de puesto individual cuando `p_org` es nulo, exigir un puesto existente y retirar EXECUTE directo público. Antes de su promoción exige reconciliación de migraciones previas y tests PostgreSQL de roles, revisiones de filas y race conditions. Test `tests/p0-position-sql-guard.test.mjs`.

**Comprobaciones efectuadas:** 31/31 pruebas unitarias Node PASS en copia local aislada (26 anteriores + 5 del contrato de acciones empresariales). Se verificaron directamente 6/6 invariantes estáticas del nuevo SQL DRAFT mediante lectura del blob en GitHub. Los tres casos nuevos del test SQL han sido incorporados al verificador de preparación, pero todavía requieren ejecución conjunta desde un checkout completo; ninguna evidencia aquí equivale a test PostgreSQL o Next.js E2E.

**Estado de certificación:** 0/5 P0 completos para Zona de abordaje. No desplegar, no modificar Stripe Live, no ejecutar migraciones ni fusionar a main hasta demostrar QA por SHA.

**Cierre adicional de perfiles mixtos:** en los cuatro puntos de entrada `app/api/positions/route.ts`, `app/positions/page.tsx`, `app/role-training/page.tsx` y `app/api/role-training/route.ts`, la consulta de bypass sin `organization_id` ahora abarca `role='learner'` **o cualquier membresía activa con `learning_position_key` configurada**, incluidos líderes con puesto de aprendizaje asignado. En `weekly_assign` y `reinforce`, un destinatario con puesto configurado tampoco recibe por API una actividad heredada sin clasificación por rol. Se verificaron directamente los cuatro guards sobre el HEAD de GitHub; pruebas E2E pendientes. SQL DRAFT sin aplicar.


## Continuación · Pruebas SQL reales preparadas para PostgreSQL descartable

Se añadió `scripts/p0-draft-db-check.mjs`, un verificador **aislado** basado en `@electric-sql/pglite` (ya declarado como devDependency del proyecto), siguiendo el patrón de `scripts/position-db-check.mjs`. No toma DSN ni credenciales de Supabase, no contacta Stripe ni lee datos de usuarios; crea roles, tablas y usuarios ficticios en memoria, ejecuta ambos borradores SQL, comprueba permisos y destruye el motor al concluir.

Cubre:
- carga real de `p0_commercial_tickets.DRAFT.sql` y `p0_position_assignment_guard.DRAFT.sql` sobre un PostgreSQL descartable;
- crear un descuento solo como owner, auditoría una vez, reintento idempotente, conflicto de payload, porcentajes fuera de rango, dueño inactivo, organización desactivada;
- revocación idempotente, denegación a no propietarios, imposible reactivar un ID revocado;
- tickets anteriores a la migración permanecen sin snapshot, nuevos tickets capturan el plan histórico, modificaciones de plan/autor son rechazadas;
- empresa: colaborador o propietario no se autoasignan, manager autorizado asigna a otro, equipo ajeno rechazado, elección individual preservada;
- roles `authenticated` y `anon` no pueden leer grants ni invocar funciones privilegiadas.

**Invocación:** `npm ci && npm run test:p0:db` desde un checkout del PR en un equipo aislado. `npm run test:p0:readiness` incluye pruebas Node, compilación TypeScript, SQL PGlite y build Next.js sin archivos .env reales. Se añadió el paso `npm run test:p0:db` al workflow `.github/workflows/ci.yml` tras `position-db-check.mjs` para impedir una integración no certificada.

**Evidencia efectiva en esta conversación:**
- `node --test tests/p0-*.test.mjs` de la copia local de políticas puras: **31/31 PASS**.
- sintaxis JavaScript del nuevo verificador: **PASS**.
- 8/8 checks de su cableado a CI/paquetes y alcance estático: **PASS**.
- **BLOCKED:** ejecutar PGlite con migraciones, SQL/RLS reales, `npm run typecheck`, build y QA E2E, porque el checkout completo con las dependencias no está disponible en este entorno y las ejecuciones GitHub Actions carecen de steps.
- **No declarar las pruebas SQL PGlite como PASS hasta ejecutar el comando.** El borrador sigue sin aplicarse a Supabase QA ni producción.

Zona de abordaje: **0/5 P0 certificados**. Mantener PR #274 DRAFT, sin producción ni PR #262.


## Continuación · Integración obligatoria PGlite y límites comprobados

**Se creó:**
- `scripts/p0-draft-db-check.mjs`: harness desechable PGlite de **ambos borradores SQL**, con roles `anon`, `authenticated`, `service_role` y datos ficticios. Valida grants y revocaciones de descuentos, snapshot de tickets, permisos por posición, cross-org, históricos sin backfill, idempotencia y prohibición de acceso público.
- Comandos `npm run test:p0:db` y `npm run test:p0:readiness` en `package.json`. `scripts/p0-readiness-check.mjs --full` ahora ejecuta PGlite además de typecheck y build.
- `.github/workflows/ci.yml`: paso obligatorio `npm run test:p0:db` en job build, después de las pruebas previas de puestos.
- El harness diferencia errores esperados de SQL: **18 casos negativos** verifican explícitamente códigos como `OWNER_REQUIRED`, `INVALID_TEAM`, `TICKET_HISTORY_IMMUTABLE` y `COMPANY_POSITION_MANAGER_REQUIRED`, o `permission denied` para roles sin permisos. No cuenta como PASS un error arbitrario.

**Verificación realizada ahora:**
- **31/31 pruebas Node** en la copia local aislada: PASS. Son solo políticas puras, sin dependencias externas.
- Sintaxis JavaScript del script `p0-draft-db-check.mjs`: PASS mediante parseo aislado; 8/8 comprobaciones de su configuración e integración CI/paquetes: PASS.
- PGlite SQL: **BLOCKED, no ejecutado**. En este contenedor no está instalada la dependencia `@electric-sql/pglite@0.5.8`, y el host de npm no resuelve. No crear resultados de PostgreSQL sin haberlos ejecutado.
- GitHub Actions en este PR sigue con jobs `steps=[]`; los runs CI, Security y Release terminan en failure sin runner ejecutado. Esto impide pruebas del checkout completo y certificación SHA.

**Próximo test certificador:** obtener un checkout aislado del PR con Node 24, `npm ci`, `npm run test:p0:db`, `npm run typecheck`, `npm run build`. En caso de falla, corregir por archivo + commit y repetir. Luego ejecutar QA RLS/RPC contra Postgres desechable, Stripe Test y PC/Android. **Zona de abordaje continúa 0/5 certificados.**


## Continuación · reservas atómicas de descuentos + integridad de Prisma Starter

**Desarrollo adicional (sin activar Checkout):**
- `supabase/local_qa_drafts/p0_discount_checkout_reservations.DRAFT.sql` agrega reservas privadas (RLS activo, EXECUTE solo service_role) sobre el grant aprobado; cada solicitud UUID solo puede tener una reserva, el cupo considera redenciones más reservas activas; bloqueo de la fila del grant con `FOR UPDATE`, liberación idempotente, ventana de 15 minutos, validación usuario/organización/plan.
- `scripts/p0-draft-db-check.mjs` incluye ahora el tercer SQL DRAFT y escenarios de cupo agotado, repetición, destinatario ajeno, reuso después de vencimiento, liberación repetida, organización activa y cómputo de redenciones confirmadas. Son tests diseñados para PostgreSQL PGlite, **aún NO ejecutados** en este entorno.
- `tests/p0-discount-reservation-sql.test.mjs`: seis tests de privacidad, locks, idempotencia y límites. Ver el contrato operativo en `docs/roadmap/P0_DISCOUNT_ATOMIC_RESERVATIONS_20261027.md`.
- **No hay captura/consumo permanente ni webhook Stripe en esta versión.** No exponer reservas a clientes, no habilitar compra descontada; se requiere Checkout Test+webhook firmado antes de activar el flujo.

**Prisma Starter:** `lib/p0/prisma-starter-view.mjs` ahora rechaza identidades con empresa indefinida/inválida, registros sin clave de organización y fechas futuras. Para evidencias revisadas con ID repetido toma la versión más reciente, no la última que apareció en el arreglo. Añadidos tres casos a `tests/p0-prisma-starter-view.test.mjs`.

**Evidencia obtenida:** suite local de políticas Node **34/34 PASS** (3 más que la anterior); análisis estructural de reservas **13/13 conformes** y sintaxis del harness PASS. **PGlite, TypeScript, build, Stripe Test y CI siguen BLOCKED/no certificados**. El contenedor no resuelve `registry.npmjs.org`; no se ejecutó SQL remoto ni se desplegó. **Zona de abordaje: 0/5 P0 certificados.**


## Continuación · Defectos funcionales comprobados y ejecución de CI (28/10 UTC)

- **P0 Owner descuentos — defecto de datos corregido.** `lib/p0/discount-authoring.mjs` usaba un patrón UUID incorrecto. La versión actual se ha leído de nuevo desde GitHub y coincide exactamente con los cinco bloques canónicos `8-4-4-4-12`; `tests/p0-discount-authoring.test.mjs` incorpora una regresión de UUID real de 36 caracteres y rechazo de truncados. El primer intento de reparación también era defectuoso (grupo adicional): se corrigió y se verificó el contenido real de la rama antes de informar PASS.
- **P0 PGlite QA — datos de prueba corregidos.** La creación de descuentos en `scripts/p0-draft-db-check.mjs` utilizaba fechas de 2030 y luego intentaba reservar cupones hoy, lo que necesariamente disparaba `DISCOUNT_GRANT_NOT_ELIGIBLE`. Ahora `scripts/p0-qa-fixtures.mjs` genera una ventana activa de prueba con fecha inicial de 1 minuto anterior y expiración 30 días después; `tests/p0-qa-fixtures.test.mjs` valida 2026, 2027, 2030, 2035 y relojes inválidos. Además el test de base incluye un grant deliberadamente futuro que DEBE rechazarse.
- **Evidencia Node realmente ejecutada en contenedor local:** `node --test /mnt/data/p0-garciloga/tests/*.test.mjs` => **38/38 PASS**, 0 FAIL. Es una copia aislada de utilidades JS, **NO una ejecución de checkout entero ni del test SQL PGlite**.
- **GitHub Actions — diagnóstico de infraestructura:** `CodeZero CI` run `40636187497` (commit anterior a este texto) tiene cuatro jobs concluidos en failure, **cada uno con 0 steps y sin runner asignado**. El intento de obtener logs del job build `122643588426` devolvió `404 BlobNotFound`. No existe evidencia de que TypeScript, npm, PostgreSQL o Next se hayan ejecutado; no atribuir a fallas de código. Verificar en ajustes de GitHub del repositorio/organización los runners autorizados, permiso de Actions y posibles bloqueos de cuotas/facturación antes de reintentar.
- Todos los SQL continúan `supabase/local_qa_drafts/*.DRAFT.sql`; sin aplicar migraciones ni conectar descuentos al cobro. Sin tocar Prisma/Detroid #262, Stripe Live o producción. **0/5 P0 certificados para Zona de abordaje**.

**Puerta siguiente:** obtener un runner operativo, ejecutar `npm ci`, `npm run test:p0:db`, `npm run typecheck`, `npm run build` y documentar PASS/FAIL por SHA; revisar las migraciones antiguas QA antes de cualquier instalación.


## Continuación · cinco P0 + certificación manual sin Actions

**Desarrollo realizado en PR #274 (DRAFT, sin despliegue):**
1. **Puestos empresa:** `learningReviewerAccess` con política pura, declaración TS y cuatro regresiones. `app/role-training/review/page.tsx` rechaza cualquier miembro learner/inactivo/ajeno antes de leer entregas o evidencias; owner/admin global conserva el alcance explícito anterior.
2. **Upgrade:** `summarizeStripeUpgradePreview` rechaza líneas Stripe Test con importes no enteros, moneda ajena y amount_due negativo. `app/p0/upgrade/upgrade-quote-client.tsx` muestra el crédito por tiempo sin usar como abono positivo sobre la factura; cotización sigue siendo solo lectura, no activa pagos.
3. **Prisma Starter:** solo se muestran etapas publicadas (o sin campo status por compatibilidad con catálogo previo). Las etapas DRAFT no aparecen como siguiente etapa ni incrementan progreso; dos regresiones nuevas.
4. **Tickets:** `supportTicketPlanHistory` evita usar el plan **actual** para inventar uno histórico; lista y detalle del desk presentan ambos por separado y revelan claramente tickets anteriores sin snapshot. Tres pruebas nuevas.
5. **Descuentos:** se conservan el validador UUID corregido, las reservas SQL atómicas DRAFT, vencimiento, límites y aislamiento. No se autoriza aún Checkout/Webhook: deben pasar Stripe Test y PostgreSQL reales.

**Alternativa a Actions:** `scripts/p0-manual-qa.mjs` y `npm run test:p0:offline` producen JSON por SHA, con tests Node, sintaxis, control de archivos de migración/pago y estado explícito PASS/FAIL/BLOCKED. Es lectura local, sin red o credenciales y siempre `arrivalEligible=false`. Instrucciones y matriz por módulo: `docs/roadmap/P0_QA_MANUAL_SIN_ACTIONS_20261027.md`.

**Evidencia honesta actual:** 48/48 pruebas unitarias Node PASS (copia parcial), 0 FAIL. En esa copia, el script offline tuvo 2 checks PASS y 4 BLOCKED porque no contenía Git y los tres SQL completos; no es una evaluación del checkout completo. 12/12 comprobaciones estructurales de integración del código conformes. **PostgreSQL PGlite, typecheck, build, Stripe Test, E2E PC/Android y CI siguen sin ejecutar:** 0/5 P0 certificados.

Mantener PR #274 en DRAFT, sin fusionar ni tocar Stripe Live, QA remoto, producción o PR #262.


## Continuación sin GitHub Actions · Cierre de accesos empresariales alternativos

**Cambios reales del PR #274 DRAFT:**

1. `lib/p0/enterprise-action-policy.mjs`: los cambios globales de perfil de puesto, asignaciones semanales y refuerzos de una empresa requieren ahora `owner/admin/manager/supervisor`; acciones heredadas no reconocidas se deniegan por defecto. `app/api/role-training/route.ts` también incluye `profile` en el bloqueo de solicitudes que omiten `organization_id`.
2. `app/api/role-training/review/route.ts`: POST a revisión humana comprueba membresía activa y rol de responsable en la empresa **antes** de cargar rúbrica, consultar evidencia o llamar el RPC con service_role. Deniega autocalificación; la página de revisión ya estaba restringida.
3. `app/api/role-training/mixed/route.ts` y `app/role-training/mixed/page.tsx`: prácticas mixtas heredadas carecen de alcance por puesto; bajo `GARCILOGA_P0_POSITION_LOCK` + sandbox, se bloquean para cuentas empresariales con puesto o rol learner, y cualquier solicitud con empresa. Omitir el parámetro de empresa deja de servir como bypass.
4. `app/api/role-training/approval-flow/route.ts`: verifica actor miembro activo del equipo y rol `owner/admin/manager/supervisor` antes de guardar configuración de aprobación con service_role.
5. `lib/advanced-assessment-server.ts`: el cargador común `advancedLearner` bloquea la simulación avanzada no asociada al puesto empresarial; sus consumidores `/decisions`, `/api/decisions/step` y `/api/decisions/submit` comparten la misma autorización.

**QA:**
- `tests/p0-enterprise-action-policy.test.mjs`: nueva autorización de perfil/asignaciones y denegación de acciones desconocidas. **49/49 tests Node ejecutados PASS** en la copia parcial de políticas de este turno (no incluye pruebas de rutas TS).
- `tests/p0-review-route-guards.test.mjs` (3 verificaciones), `tests/p0-mixed-route-guards.test.mjs` (3), `tests/p0-advanced-route-guards.test.mjs` (2), todos añadidos al `npm run test:p0:offline` y al `scripts/p0-readiness-check.mjs`. **Ninguno se ha ejecutado en checkout íntegro todavía**.
- Comprobación de readback de GitHub: 9/9 invariantes de posición de guardias y orden de autorización correctas. Es validación estructural, **no** una ejecución E2E de APIs.
- **BLOCKED:** SQL PostgreSQL/RLS, typecheck Next, Playwright, Android, Stripe Test y runners de GitHub.

Las restricciones P0 siguen siendo **sandbox-only** hasta reconciliar las RPC y RLS de QA. No declarar posición empresarial certificada sin ejecutar ataques de bypass con un usuario QA real. **Zona de abordaje: 0/5 certificados**. Nada desplegado ni aplicado en Supabase remoto, Stripe Live o PR #262.


## Continuación · SQL fail-closed y cupones reales de Stripe Test (27/10)

**Seguridad de puestos y aislamiento multiempresa (P0):**
- Se corrigió el borrador `supabase/local_qa_drafts/p0_position_assignment_guard.DRAFT.sql`: si el actor es un aprendiz con membresía empresarial activa o tiene un puesto asignado, `set_training_position(..., p_org := null, ...)` devuelve `COMPANY_POSITION_REQUIRES_ORGANIZATION`, incluso si se invoca mediante service_role. El control no depende exclusivamente del formulario.
- La función también exige que **el destinatario** esté activo y no eliminado antes de asignar posición (no basta con que el manager esté activo).
- `scripts/p0-draft-db-check.mjs` ahora usa dos identidades distintas: empleado empresarial (rechazado sin organización) e individuo real sin membresía (puede autoelegir posición), además de un destinatario suspendido que se rechaza. Tests estructurales ampliados en `tests/p0-position-sql-guard.test.mjs`.
- Los SQL siguen **DRAFT** y las nuevas pruebas de DB **no se han ejecutado en PostgreSQL**; no reclamar RLS o concurrencia PASS.

**Descuentos privados (P0):**
- Nuevo `lib/p0/stripe-test-coupon.mjs` y declaración TS: valida porcentaje autorizado en saltos de 5, duración de una sola factura, vigencia, cupos, precio mensual activo y que el producto de Stripe Test sea exactamente el del plan elegido cuando el cupón tiene restricciones de producto.
- `app/api/admin/p0-discounts/route.ts` recupera cupón y precio configurado únicamente usando `GARCILOGA_STRIPE_TEST_SECRET_KEY` con prefijo `sk_test_`, valida el precio de catálogo esperado con `monthlyAmount` y solo entonces ejecuta `p0_discount_grant_create`. Sin cobro, checkout o webhook.
- `app/admin/p0-discounts/discount-editor.tsx` explica la falta de precio Test y las diferencias frente al precio comercial.
- `tests/p0-stripe-test-coupon.test.mjs` 4 pruebas Node **PASS** en copia local, incluidas restricciones de producto, cupón vencido, cuota agotada y factura recurrente incompatible. `tests/p0-stripe-coupon-route-guards.test.mjs` contiene 3 pruebas estáticas adicionales pendientes de ejecución en checkout completo.
- Ambas suites incluidas en los controles manuales y de readiness, sin usar GitHub Actions.

**Evidencia:** `node --test tests/p0-*.test.mjs` en copia parcial: **53/53 PASS**; no constituye revisión SQL, compilación completa, integración Stripe ni E2E. Mantener **0/5 P0 certificados**. Ningún cambio en producción, Stripe Live, migraciones remotas ni Prisma/Detroid PR #262.


## Continuación · seguridad Stripe y confiabilidad de QA offline

- `buildUpgradePreviewIntent` valida prefijos concretos de Stripe: `sub_` para suscripción, `si_` para elemento y `price_` para precio; antes una regex genérica admitía referencias de tipo incorrecto. Se agregó una regresión con seis ejemplos adversarios sin iniciar ningún cobro.
- `parseDiscountAuthoringInput` y `selectCheckoutDiscount` usan un validador horario RFC3339 compartido: no aceptan fechas sin offset, overflow de horas ni fechas imposibles; conservan compatibilidad con microsegundos PostgreSQL.
- `scripts/p0-manual-qa.mjs` usa el nuevo contrato `manualGateStatus`: todas las pruebas offline PASS no pueden producir exit 0 mientras falten certificaciones externas. Un SQL DRAFT presente pero inseguro es FAIL. Cuatro tests unitarios nuevos de política más cuatro de calendario y uno de IDs Stripe.
- **Evidencia ejecutada en espejo parcial:** 64/64 Node PASS, sintaxis Node verificada, verificador offline exit 2 (BLOCKED) como se esperaba. Este resultado no reemplaza el checkout completo, typecheck Next.js, PostgreSQL, Stripe Test, E2E ni la certificación de CI para el SHA.
- Mantener **PR #274 DRAFT, 0/5 P0 certificados**. Sin fusiones, despliegues, Stripe Live, migraciones Supabase remotas o cambios al PR #262.
