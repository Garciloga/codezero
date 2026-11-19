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
| D5 | Alta (reproducibilidad) | `main` | Orden de migraciones: al menos 13 migraciones dependen de objetos que se crean en migraciones con fecha posterior (p. ej. `20261104093000` → `talent_network_candidates` de `20261105120000`; `20261104101000` → `commercial_modules` de `20261107090000`) | Abierto |
| D6 | Alta (reproducibilidad) | `main` | `20261108130000_platform_internal_owner_unrestricted.sql` exige un UUID de organización de producción (`INTERNAL_GARCILOGA_SOURCE_NOT_FOUND`); en cascada no aplican 4 más (`enterprise_live_license_delivery`, `…grant_member_visibility`, `…monthly_billing`, `commercial_recompute_preserve_manual_grants`) | Abierto |
| D7 | Media (privacidad) | PR #742 | Riesgo comprobado: con el umbral de 3 respuestas, la diferencia entre agregados sucesivos revela la calificación individual de la 4.ª persona (la prueba la reconstruye exactamente) | **Corregido**: `perf_external_summary` solo publica agregados con el ciclo cerrado (ya no entran respuestas), así que comparar resúmenes no aísla a nadie |
| D8 | Media (legal) | PR #742 | Retirar el consentimiento después de `reviewed` se acepta, pero no purga ni oculta la evidencia | Abierto: falta política de retención y supresión |
| D9 | Media (legal) | PR #742 | Al vencer el enlace (14 días), la persona candidata ya no puede retirar el consentimiento por token | **Corregido**: el vencimiento solo limita otorgar o rechazar; el retiro sigue disponible mientras exista el caso |
| D10 | Alta (comercial) | `main` | `organization_contracts.plan_name` solo admite `starter|pro|enterprise`. **Los planes Free/Core/Workforce/Growth/Complete y Personal Aprende/Profesional no existen como contratos** en la BD ni como claves en `lib/` | Abierto: es una decisión de producto |

## 3. Reporte por módulo / paquete

Escala: COMPLETO = funcionalidad + evidencia ejecutada · PARCIAL = existe con evidencia parcial · BLOQUEADO = no implementado o sin forma de verificarlo.

| Módulo | Estado | Implementado | Evidencia ejecutada | Pendiente |
|---|---|---|---|---|
| Evaluaciones externas 90/180/270/360 | **PARCIAL** | BD: `review_mode`, invitaciones con token SHA-256, expiración, revocación, un solo envío, resumen con k≥3 solo con el ciclo cerrado. UI: panel de administración e invitado público (noindex, sin Referer) | 20 pruebas SQL + 6 lecturas de pantalla bajo RLS PASS; test de UI (traducciones, banderas, RPC↔firma SQL, doble clic) PASS; TypeScript PASS | Revisión visual/manual NOT RUN (no hay Supabase de pruebas en el entorno); correo; guía Nara al activarlo |
| Evaluaciones 360 — precios (Cert. 3) | **PARCIAL** | `quote360GroupCycle` (borrador, `grantsEntitlements:false`) | 11→rechazado · 12→Team · 13/21→Business · 22/45→Corporate · 46/100→Enterprise · 101→varios ciclos · individual→rechazado (PASS) | Aprobación del catálogo; **«ciclo incluido en Growth/Complete sin doble cobro» NO implementado** (la función lo excluye de forma explícita) |
| Screening Background | **PARCIAL** | BD: casos, 12 controles, consentimiento por token, rechazo/retiro (también tras vencer el enlace), auditoría append-only, finalización humana. UI: casos, detalle con controles y bitácora, consentimiento público | 15 pruebas SQL + lecturas de pantalla bajo RLS PASS; test de UI PASS | Storage privado/descargas (no existe), roles RH delegados, D8, revisión legal MX, revisión visual NOT RUN |
| Planes y navegación (Cert. 1) | **BLOQUEADO** | Matriz de capacidades existente (`lib/plan-capability-matrix.ts`) | Fail-closed de módulo por contrato (org C) PASS en SQL | Los 8 planes pedidos no existen (D10); la matriz de roles×orgs×seats×contratos no está certificada; 3 fallos preexistentes de navegación en `npm test` |
| Time Off | **PARCIAL** | Existente en `main` (PR #604/#600 en draft) | `leave*` 96/96 PASS | BD/RLS de `leave_pto_*` dentro de la cadena completa sin pruebas funcionales específicas |
| Time Tracking | **PARCIAL** | Existente en `main` | `time-tracking-db-check` PASS (RLS, append-only, periodo cerrado) | Geocerca/QR/offline sin evidencia ejecutada |
| Prisma | **PARCIAL** | Existente | Unit PASS | `prisma-season-db-check` NOT RUN (requiere Postgres) |
| Academia y planes de desarrollo | **PARCIAL** | Existente | `academy-assignments`, `learning-ecosystem`, `people-development` PASS | UI sin revisión |
| Talent y separación de servicios | **PARCIAL** | Existente | `talent-foundation`, `talent-candidate` PASS | La separación SaaS/servicio humano en cobro no está verificada con Stripe Test |
| Harkat / Nara | **PARCIAL** | Existente | Las pruebas de guías Nara pasan; el PR no agrega rutas, así que no requiere guía nueva | Cuando se agreguen pantallas de Evaluaciones externas y Screening, cada una necesita su guía en `lib/usage-guides/` (AGENTS.md) |
| Precios y Stripe (Cert. 5) | **BLOQUEADO** | Solo borradores | Ninguna | Aprobación expresa del catálogo; catálogo Stripe Test; checkout, webhook, seats, prorrateo, idempotencia: todo NOT RUN. **Stripe Live: sin cambios** |
| Experiencia (Cert. 6) | **PARCIAL** | Pantallas nuevas en ES/EN/PT/FR (178 cadenas traducidas, verificadas por test), botones de una sola interacción, estados vacíos, de error y de enlace vencido, reutilizando el CSS existente con tokens claro/oscuro | Tests estáticos PASS | Full HD/Android/contraste/accesibilidad con lector de pantalla: NOT RUN (no hay revisión visual ni E2E, por instrucción). `main` tiene fallos i18n preexistentes en en/pt/fr |

## 4. Base de datos

### 4.1 Migraciones
- La cadena completa se reprodujo en orden de nombre de archivo: **405/410** aplicadas tras reintentos. 13 requirieron diferirse por orden (D5); 5 no aplican (D6).
- Las 2 migraciones del PR aplican limpias al final de la cadena. Solo están escritas: **no se ejecutaron en producción**.
- Funciones SECURITY DEFINER del PR: todas con `search_path=''` y `revoke … from public,anon,authenticated` antes del grant explícito. PASS.

### 4.2 Funcionales SQL (41/41: correcciones D1, D7, D9 + lecturas de las pantallas)
Cubren: tokens caducados, usados y revocados; acceso cruzado entre organizaciones A y B; empleado frente a administrador; anon frente a authenticated; umbral mínimo de 3 respuestas; inmutabilidad de la auditoría; consentimiento (otorgar, rechazar, retirar) y sondas de riesgo (D7–D9).

## 5. Porcentaje global verificable

De 12 áreas certificables (8 módulos + planes + 360/precios + Stripe + experiencia): **0 COMPLETAS, 10 PARCIALES, 2 BLOQUEADAS** (planes y Stripe). Cobertura verificable aproximada: **~40 %**. No es certificación integral. Que el build o el typecheck pasen no equivale a certificar.

## 6. Conclusión

**Listo para integrarse (con aprobación del propietario):** las migraciones de PR #742 con las correcciones D1–D3, D7 y D9 como *fundación de BD*, porque no exponen UI ni cobro. Requisito: que los checks de CI vuelvan a ejecutarse de verdad.

**Bloquea producción:**
1. CI que no ejecuta jobs (causa sin confirmar; revisar Actions/billing de la cuenta).
2. D5–D6: la base no se puede reconstruir desde cero (afecta a la recuperación ante desastres y a las bases de prueba).
3. D8: retención y supresión de la evidencia de Screening tras el retiro del consentimiento (decisión legal).
4. `next` 16.4.3 con vulnerabilidad conocida: el build de producción no termina hasta actualizarlo. **Verificado que el PR #654 (next 16.4.6) lo resuelve** (build PASS); falta tu aprobación para fusionarlo.
5. Revisión visual con datos reales (Supabase de pruebas): formularios, listas y resultados agregados.

**Decisiones del propietario para comercializar:**
1. Aprobar o ajustar el catálogo (Core/Workforce/Growth/Complete, Aprende/Profesional) y su modelo de datos, que hoy no existe (D10).
2. Aprobar los precios 360 (Team $2,990 … Enterprise $22,990 MXN sin IVA) y definir cómo se consume un ciclo incluido en Growth/Complete sin doble cobro.
3. Autorizar la creación del catálogo en **Stripe Test** (Live sin cambios).
4. Validación legal MX de Screening y la política de retención y supresión tras el retiro del consentimiento.
