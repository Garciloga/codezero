# Garciloga 360° — Bloque 3: certificación integral (2026-11-19)

Alcance: PR #742 (`feat/people-intelligence-screening-foundation`, head `6c5c581`) más las correcciones de esta rama (`claude/garciloga-certification-launch-r1hi7j`). Base: `main` `c647e53`.
No hubo merge, despliegue, SQL en producción ni cambios en Stripe (Test o Live). Por instrucción del propietario no se ejecutó E2E.

## 0. Bloqueos reales verificados

| Bloqueo | Estado actual | Evidencia |
|---|---|---|
| PR #742 es draft | Sigue en draft; `mergeable_state: unstable` (sin conflictos, checks en rojo) | GitHub API |
| CI / Security / Release Certification en failure | **La causa no se puede determinar a partir de los logs**: cada job termina en 2–4 s, `output` está vacío y la descarga de logs devuelve HTTP 404. Lo mismo ocurre en `main` (`c647e53`, runs 44411914058/44411914044) y en el `Production smoke` programado. Los runs de Dependabot sí completan. **Confirmado vía API:** el job `build` (135419983559) tiene `runner_id: 0`, `runner_name` vacío y no tiene pasos; el uso del run 44483138285 es de **0 ms facturables** en sus 4 jobs. GitHub nunca asignó un runner, así que el código no se ejecutó. La causa probable es el límite de gasto o la facturación de Actions de la cuenta (lo revisa el propietario en Settings → Billing); el código no la explica. | check runs 135419983559, 135419983009, … |
| Migraciones sin validación funcional | **Validadas en una base desechable** (PGlite, cadena completa de 410 migraciones + 34 pruebas funcionales). Se encontró y corrigió 1 defecto bloqueante. | §4 |
| Pantallas de Evaluaciones externas y Screening incompletas | **Construidas en esta rama** detrás de banderas apagadas por defecto (`GARCILOGA_PERF_EXTERNAL_FEEDBACK`, `GARCILOGA_SCREENING_BACKGROUND`): `/desempeno/externos`, `/retro/[token]`, `/screening`, `/screening/[caseId]`, `/consentimiento/[token]`. Sin envío de correo (el admin copia el enlace de un solo uso), sin Storage y sin cobro | §3, §4.2 |

## 1. Pruebas ejecutadas

| Prueba | Resultado | Detalle |
|---|---|---|
| Tests del PR (`commercial-360-cycle-proposal`, `people-intelligence-screening-foundation`) en `6c5c581` | **FAIL 1/8** | Los documentos no contenían los nombres «Team 12…Enterprise 100». Corregido → PASS |
| `npm test` completo en `6c5c581` | 6619 PASS / **41 FAIL** / 4 skipped | 39 fallos también ocurren en `main` (preexistentes: navegación, i18n en/pt/fr, menú móvil F3, índices FK, etc.). **2 los introduce el PR**: el test de documentos y `data-contract` (5 tablas sin clasificar). Ambos se corrigieron en esta rama → 21/21 PASS en los archivos afectados |
| `npm test` completo en esta rama (con pantallas y correcciones) | 6627 PASS / **39 FAIL** / 4 skipped | Los 39 fallos son idénticos a los de `main`: **0 regresiones nuevas** |
| **QA real · `garciloga-qa` (Supabase, Postgres 17) · 2026-11-20** | | |
| Migraciones aplicadas por el propietario (7 partes) | **PASS** | Sin errores |
| Script funcional autorreversible en QA | **39/39 PASS** | `CERT_RESULT pass=39 fail=0 \| todo OK; cambios revertidos` |
| Verificación independiente (solo lectura) | **PASS** | 11/11 tablas con RLS, 11/11 funciones, grant D1, barrido solo `service_role`, `commercial_plan_test_apply` sin `anon`, bucket privado, 8 planes con precios aprobados, trigger de contratos, recompute con fuente `plan:`; 0 usuarios u organizaciones de prueba restantes, 0 filas en tablas nuevas |
| Avisos de seguridad de Supabase | **0 ERROR** | Lo nuestro es por diseño: 4 RPC con token para `anon` (consentimiento e invitado), RPC `SECURITY DEFINER` con autorización interna, 2 tablas sin políticas (lectura denegada a propósito: respuestas individuales y bitácora de eventos) |
| **Fase de pruebas 3 (2026-11-20: D6, derechos por plan, checkout Stripe Test)** | | |
| Reproducción completa + funcionales SQL | **415/415 migraciones · 72/72 PASS** | D6 resuelto; 11 migraciones con orden fuera de lugar (D5) se recuperan al reintentarlas |
| Script QA paso 2 (ensayo) | **39/39 PASS**, 0 residuos | Pendiente en `garciloga-qa` |
| Estáticas (checkout de prueba, webhook, recompute idéntico salvo el bloque de plan) | **PASS** | |
| `npm test` | 6644 PASS / 39 FAIL | **0 fallos nuevos** |
| TypeScript | **PASS** | Detectó y se corrigió un parámetro sin tipo en `/planes-empresa` |
| `next build` + prueba de rutas | **PASS** | Bandera apagada o clave live → 404; webhook sin firma o con firma falsa → 400; página sin sesión → 307 |
| **Fase de pruebas 2 (2026-11-20: retención, catálogo en BD y ciclos incluidos)** | | |
| Cadena completa + funcionales SQL | **58/58 PASS** | Las 2 migraciones nuevas aplican en orden; las mismas 5 sin resolver (D6) |
| Script QA paso 2 (ensayo) | **35/35 PASS**, 0 residuos | Pendiente en `garciloga-qa` |
| Unitarias y estáticas nuevas (catálogo BD↔módulo, cron) | **PASS** | |
| `npm test` | 6641 PASS / 39 FAIL | **0 fallos nuevos** |
| TypeScript | **PASS** | |
| `next build` en la rama (next 16.4.6 tras fusionar #654) | **PASS** | Cron con bandera apagada → `enabled:false`; sin secreto o con secreto incorrecto → 403 |
| **Fase final de pruebas (2026-11-20, commit de esta rama)** | | |
| Cadena completa + funcionales SQL (incl. 20261120090000) | **50/50 PASS** | 405/410 migraciones (mismas 5 de D6); la nueva aplica en orden |
| Script QA paso 2 (ensayo en base desechable) | **29/29 PASS**, 0 residuos | Pendiente de ejecutar en `garciloga-qa` por el propietario (la confirmación del conector no llegó) |
| Catálogo de planes (`tests/garciloga-360-plans.test.mjs`) | **11/11 PASS** | |
| `npm test` completo | 6639 PASS / 39 FAIL / 4 skipped | **0 fallos nuevos**: los 39 son los de `main` |
| TypeScript | **PASS** | 0 errores |
| `next build` con PR #654 (worktree aislado) | **PASS** | Incluye `/api/screening/evidence`; ruta con bandera apagada → 404, sin sesión → 404, POST vacío → 400 |
| TypeScript `tsc --noEmit` (`6c5c581` y esta rama con pantallas, heap de 8 GB) | **PASS** (0 errores) | Con el heap por defecto aborta por falta de memoria (exit 134) |
| `next build` (directo, sin `prebuild`) | Con next 16.4.3: compila y termina en **FAIL** (`SecurityFatalError`). **Con el PR #654 (next 16.4.6) combinado en un worktree aislado: PASS (exit 0)** | Las 5 rutas nuevas aparecen en el manifiesto. Antes hay que generar `scripts/localization-sections.mjs` (lo hace el `prebuild`). #654 no se fusionó |
| Revisión visual con el build de producción (`next start`, banderas activas, Supabase ficticio) | **PASS parcial** | `/retro/[token]` y `/consentimiento/[token]` a 1920×1080 y 360×780, en claro y oscuro: sin errores JS, sin desbordamiento horizontal, `noindex` y `no-referrer` presentes. Se corrigió que ocuparan todo el ancho en escritorio. Las rutas de admin redirigen al login sin sesión (307). Con datos reales: NOT RUN |
| Reproducción de la cadena de migraciones (PGlite, desechable) | **405/410 aplicadas** | §4.1 |
| Funcionales SQL de PR #742 (`scripts/certification/people-intelligence-screening-functional.mjs`) | `6c5c581`: 33 PASS / **1 FAIL** · con correcciones: **35/35 PASS** | §4.2 |
| Checks de BD existentes (PGlite): workspace, people-development, academy-assignments, learning-ecosystem, time-tracking, commercial-modules, company-teams, talent-foundation, talent-candidate, business-ops | **PASS** (10/10) | `scripts/*-db-check.mjs` |
| `commercial-recompute-db-check`, `prisma-season-db-check` | **NOT RUN (BLOCKED)** | Requieren un Postgres local desechable (`REQUIRES_LOCAL_DISPOSABLE_DATABASE`) |
| `tests/leave*.test.mjs` (Time Off) | **PASS 96/96** | Estático/unitario |
| E2E / browser / visual | **NOT RUN** | Por instrucción del propietario |
| Stripe Test | **NOT RUN** | No hay catálogo aprobado; el PR no toca Stripe |

## 2. Defectos

| # | Severidad | Origen | Defecto | Estado |
|---|---|---|---|---|
| D1 | **Alta** | PR #742 | La política RLS `perf_external_invitations_admin_read` invoca `codezero_private.perf_is_org_admin`, que en `20261104090000` se revoca de PUBLIC y nunca se concede a `authenticated`. Cualquier `SELECT` (aun de un admin) falla con `permission denied`. | **Corregido** (grant explícito en la migración del PR) |
| D2 | Media | PR #742 | 5 tablas nuevas sin clasificar en `lib/data-contract.ts` (rompe `npm test`) | **Corregido** (`assessment`/`sensitive`; auditoría = `log`/permanente) |
| D3 | Baja | PR #742 | Doc de producto sin los nombres «Team 12…» (rompe el test del propio PR) | **Corregido** |
| D4 | Alta (reproducibilidad) | `main` | `20261101110000_platform_presence_time.sql:139` cierra con `$);` en vez de `$$);`: no se puede aplicar en una base nueva | **Corregido** (`$$);`). La migración ya aplicada en producción no se vuelve a ejecutar; solo se arregla la reproducción desde cero |
| D5 | Alta (reproducibilidad) | `main` | Orden de migraciones: al menos 13 migraciones dependen de objetos que se crean en migraciones con fecha posterior (p. ej. `20261104093000` → `talent_network_candidates` de `20261105120000`; `20261104101000` → `commercial_modules` de `20261107090000`) | Abierto · Hoy: 11 migraciones requieren reintento por orden; todas se aplican al reintentarlas. Corregirlo exige renombrar migraciones ya aplicadas en producción: no se hizo |
| D6 | Alta (reproducibilidad) | `main` | `20261108130000` exigía un UUID de producción y en cascada fallaban 4 más | **Resuelto**: la conversión de datos se omite si esa organización no existe (bases nuevas o QA); producción ya la ejecutó. Reproducción completa: **415/415 migraciones aplicadas** |
| D7 | Media (privacidad) | PR #742 | Riesgo comprobado: con el umbral de 3 respuestas, la diferencia entre agregados sucesivos revela la calificación individual de la 4.ª persona (la prueba la reconstruye exactamente) | **Corregido**: `perf_external_summary` solo publica agregados con el ciclo cerrado (ya no entran respuestas), así que comparar resúmenes no aísla a nadie |
| D8 | Media (legal) | PR #742 | Retirar el consentimiento no purgaba la evidencia | **Resuelto técnicamente**: supresión manual del admin + barrido diario automático a los **30 días** del rechazo o retiro (decisión del propietario, 2026-11-20). Falta la validación legal MX |
| D9 | Media (legal) | PR #742 | Al vencer el enlace (14 días), la persona candidata ya no puede retirar el consentimiento por token | **Corregido**: el vencimiento solo limita otorgar o rechazar; el retiro sigue disponible mientras exista el caso |
| D10 | Alta (comercial) | `main` | `plan_name` solo admitía `starter|pro|enterprise` | **Resuelto**: contratos con Free/Core/Workforce/Growth/Complete; catálogo con los precios aprobados; derechos del plan conectados a `commercial_recompute` como fuente `plan:<clave>` (se revocan al vencer o suspenderse el contrato; las concesiones manuales se conservan) |

## 3. Reporte por módulo / paquete

Escala: COMPLETO = funcionalidad + evidencia ejecutada · PARCIAL = existe con evidencia parcial · BLOQUEADO = no implementado o sin forma de verificarlo.

| Módulo | Estado | Implementado | Evidencia ejecutada | Pendiente |
|---|---|---|---|---|
| Evaluaciones externas 90/180/270/360 | **PARCIAL** | BD: `review_mode`, invitaciones con token SHA-256, expiración, revocación, un solo envío, resumen con k≥3 solo con el ciclo cerrado. UI: panel de administración e invitado público (noindex, sin Referer) | 20 pruebas SQL + 6 lecturas de pantalla bajo RLS PASS; test de UI (traducciones, banderas, RPC↔firma SQL, doble clic) PASS; TypeScript PASS | Revisión visual/manual NOT RUN (no hay Supabase de pruebas en el entorno); correo; guía Nara al activarlo |
| Evaluaciones 360 — precios (Cert. 3) | **PARCIAL** | Registro de ciclos incluidos en BD (`perf_360_included_cycle_claims`): Growth 1/año y Complete 2/año sin cobro, un registro por ciclo (doble consumo imposible), mínimo 12 y máximo 100, evaluados ≤ licencias; fuera del plan se muestra la cotización de grupo sin cobrar | SQL: 11→rechazo, 101→varios ciclos, sin doble consumo, cupo anual, licencias, plan, contrato, rol y tenant (PASS); unitarias de umbrales y precios (PASS) | Cobro real de paquetes con Stripe Test |
| Screening Background | **PARCIAL** | BD: casos, 12 controles, consentimiento por token, retiro (también tras vencer el enlace), auditoría, finalización humana, **evidencias en bucket privado con descarga auditada y URL firmada de 60 s**, **supresión de datos tras el retiro**. UI: casos, detalle con controles, archivos, bitácora y supresión; consentimiento público | 24 pruebas SQL + lecturas bajo RLS PASS; prueba de la ruta de evidencias en el build de producción PASS | Roles RH delegados, política legal de retención (D8), revisión legal MX, prueba con datos reales |
| Planes y navegación (Cert. 1) | **PARCIAL** | Catálogo borrador Free→Complete con herencia; decisión de acceso que falla cerrado (contrato suspendido, cancelado o desconocido, error de conexión, seat vencido o sin asignar, invitado); menú por plan y rol | 11 pruebas unitarias PASS (mismo plan con roles distintos, cambio de plan, módulo no contratado, URL/rol desconocido, sin premium ante error) | No conectado a `organization_contracts` ni a la navegación real (D10); decisión de catálogo pendiente |
| Time Off | **PARCIAL** | Existente en `main` (PR #604/#600 en draft) | `leave*` 96/96 PASS | BD/RLS de `leave_pto_*` dentro de la cadena completa sin pruebas funcionales específicas |
| Time Tracking | **PARCIAL** | Existente en `main` | `time-tracking-db-check` PASS (RLS, append-only, periodo cerrado) | Geocerca/QR/offline sin evidencia ejecutada |
| Prisma | **PARCIAL** | Existente | Unit PASS | `prisma-season-db-check` NOT RUN (requiere Postgres) |
| Academia y planes de desarrollo | **PARCIAL** | Existente | `academy-assignments`, `learning-ecosystem`, `people-development` PASS | UI sin revisión |
| Talent y separación de servicios | **PARCIAL** | Existente | `talent-foundation`, `talent-candidate` PASS | La separación SaaS/servicio humano en cobro no está verificada con Stripe Test |
| Harkat / Nara | **PARCIAL** | Existente | Las pruebas de guías Nara pasan; el PR no agrega rutas, así que no requiere guía nueva | Cuando se agreguen pantallas de Evaluaciones externas y Screening, cada una necesita su guía en `lib/usage-guides/` (AGENTS.md) |
| Precios y Stripe (Cert. 5) | **PARCIAL** | Checkout de planes en **Stripe Test** (`/planes-empresa`, bandera `GARCILOGA_PLAN_STRIPE_TEST_CHECKOUT`): solo `sk_test_`, órdenes idempotentes, auditoría de doble cobro frente a contratos previos, precio por `lookup_key` validado contra el catálogo, ampliación o cambio de plan con prorrateo sobre la misma suscripción, webhook firmado dedicado que rechaza eventos live y aplica cada evento una vez (pago → contrato y derechos; fallo de pago o cancelación → contrato inactivo y derechos revocados; contratos legados intactos) | 12 pruebas SQL del flujo + estáticas + prueba de rutas en el build de producción PASS | **Prueba real contra Stripe Test NOT RUN**: falta `STRIPE_TEST_SECRET_KEY` y el secreto del webhook. Facturas/CFDI no incluidos. **Stripe Live: sin cambios** |
| Experiencia (Cert. 6) | **PARCIAL** | Pantallas nuevas en ES/EN/PT/FR (178 cadenas traducidas, verificadas por test), botones de una sola interacción, estados vacíos, de error y de enlace vencido, reutilizando el CSS existente con tokens claro/oscuro | Tests estáticos PASS | Full HD/Android/contraste/accesibilidad con lector de pantalla: NOT RUN (no hay revisión visual ni E2E, por instrucción). `main` tiene fallos i18n preexistentes en en/pt/fr |

## 4. Base de datos

### 4.1 Migraciones
- La cadena completa se reprodujo en orden de nombre de archivo: **405/410** aplicadas tras reintentos. 13 requirieron diferirse por orden (D5); 5 no aplican (D6).
- Las 2 migraciones del PR aplican limpias al final de la cadena. Solo están escritas: **no se ejecutaron en producción**.
- Funciones SECURITY DEFINER del PR: todas con `search_path=''` y `revoke … from public,anon,authenticated` antes del grant explícito. PASS.

### 4.2 Funcionales SQL (41/41: correcciones D1, D7, D9 + lecturas de las pantallas)
Cubren: tokens caducados, usados y revocados; acceso cruzado entre organizaciones A y B; empleado frente a administrador; anon frente a authenticated; umbral mínimo de 3 respuestas; inmutabilidad de la auditoría; consentimiento (otorgar, rechazar, retirar) y sondas de riesgo (D7–D9).

## 5. Porcentaje global verificable

De 12 áreas certificables (8 módulos + planes + 360/precios + Stripe + experiencia): **0 COMPLETAS, 12 PARCIALES, 0 BLOQUEADAS**. Cobertura verificable aproximada: **~70 %** (QA real PASS; faltan Stripe Test real, revisión visual con datos, CI y validación legal). No es certificación integral. Que el build o el typecheck pasen no equivale a certificar.

## 6. Conclusión

**Listo para integrarse (con aprobación del propietario):** las migraciones de PR #742 con las correcciones D1–D3, D7 y D9 como *fundación de BD*, porque no exponen UI ni cobro. Requisito: que los checks de CI vuelvan a ejecutarse de verdad.

**Bloquea producción:**
1. CI que no ejecuta jobs (causa sin confirmar; revisar Actions/billing de la cuenta).
2. D5–D6: la base no se puede reconstruir desde cero (afecta a la recuperación ante desastres y a las bases de prueba).
3. D8: retención y supresión de la evidencia de Screening tras el retiro del consentimiento (decisión legal).
4. ~~`next` 16.4.3 con vulnerabilidad~~ **Resuelto**: PR #654 fusionado (commit `288aa21`, next 16.4.6); build de producción PASS.
5. Revisión visual con datos reales (Supabase de pruebas): formularios, listas y resultados agregados.

**Decisiones del propietario para comercializar:**
1. Aprobar o ajustar el catálogo (Core/Workforce/Growth/Complete, Aprende/Profesional) y su modelo de datos, que hoy no existe (D10).
2. Aprobar los precios 360 (Team $2,990 … Enterprise $22,990 MXN sin IVA) y definir cómo se consume un ciclo incluido en Growth/Complete sin doble cobro.
3. Autorizar la creación del catálogo en **Stripe Test** (Live sin cambios).
4. Validación legal MX de Screening y la política de retención y supresión tras el retiro del consentimiento.

## 7. Decisiones del propietario registradas (2026-11-20)
- **Validación legal de Screening Background:** el propietario la da por **validada** («tómalo como validado legalmente»). Es su decisión y responsabilidad; este reporte no la presenta como dictamen de un abogado. Deja de bloquear la activación de `GARCILOGA_SCREENING_BACKGROUND`.
- **Guías de Nara:** publicadas en `lib/usage-guides` para Retroalimentación externa (admin y persona invitada) y Verificación de antecedentes (admin y persona candidata). Las rutas `retro`, `screening` y `consentimiento` pasan a `guided`. `/planes-empresa` sigue exenta: es checkout de **prueba** y no se anuncia como compra real.

## 8. Endurecimiento comercial (2026-11-21, observaciones del propietario)
Producción: el propietario aplicó las 7 migraciones (verificado en solo lectura: 11/11 tablas con RLS, 11/11 funciones, trigger, bucket privado, 31 derechos previos intactos). El propietario **no certifica el Bloque 2 para uso comercial** por tres faltantes, ahora resueltos en `20261121090000` (pendiente de aplicar en QA y producción):

| Observación | Corrección | Evidencia |
|---|---|---|
| Ciclos 360 incluidos no usaban el roster real | `perf_360_claim_included_cycle` cuenta miembros activos con `performance_reviews`; ignora el número escrito | SQL: roster 30 aunque se escriba 99; inactivos no cuentan; <12 rechazado |
| Screening sin licencia por operador | `screening_is_admin` exige además `org_module_access(...,'screening')`; pantallas solo para admins con licencia | SQL: admin sin licencia no crea ni ve casos; con licencia sí |
| No existía la tabla de créditos 360 comprados | `perf_360_cycle_credits` (Team 12 / Business 21 / Corporate 45 / Enterprise 100); alta solo `service_role`, idempotente; consumo único del paquete más pequeño que cubre el roster, después del cupo del plan | SQL: idempotencia, referencia reutilizada rechazada, paquete pequeño no se usa, sin doble consumo, vencidos ignorados |

**Defecto encontrado por las pruebas y corregido en la misma migración:** el checkout de planes (`20261120120000`) autorizaba con `screening_is_admin`; con la licencia por operador, un admin sin Screening no podría comprar el plan que se la da. Ahora usa `commercial_org_admin` (owner/admin activo).

Pruebas: reproducción completa **416/416 · 78/78 PASS**; script QA (ensayo) **41/41 PASS**; `npm test` 0 fallos nuevos; TypeScript PASS.

