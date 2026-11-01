# Garciloga Business Operations — PROGRESS (Frente 1)

- **Rama:** `ccr-6d18db1a-j5ox9h` (rama asignada a esta sesión; equivale a la propuesta `feat/business-operations-parallel`). Base: `b6011eb` (`main` al iniciar).
- **SHA evaluado:** ver el último commit de esta rama que modifica este archivo; la evidencia de abajo se obtuvo sobre el árbol de `170648d` + la corrección CSS y los archivos de QA incluidos en el mismo commit que este documento.
- **Fecha:** 2026-11-01.
- **Producción:** sin cambios. Sin merge a `main`, sin despliegue, sin migraciones aplicadas a QA ni producción, sin cobros.

## Escala de estados

`NOT STARTED` → `IN PROGRESS` → **`IMPLEMENTED`** (backend + UI + persistencia + seguridad + pruebas locales) → `QA PASSED` (E2E autenticado en entorno QA) → `READY FOR RELEASE` → `DEPLOYED`.
Ningún módulo se declara `COMPLETED`/`QA PASSED`: falta el E2E autenticado en un Supabase QA real (BLOCKED, ver abajo).

## Evidencia de pruebas

| Suite | Comando | Resultado |
|---|---|---|
| Dominio + contratos + adaptador Nara (12 casos) | `node --test tests/business-operations-domain.test.mjs` | **PASS** |
| Estáticas de seguridad/encapsulamiento/UX (9 casos) | `node --test tests/business-operations-static.test.mjs` | **PASS** |
| BD en PGlite: RLS, multiempresa, roles, máquinas de estado, auditoría, eventos (13 bloques) | `node scripts/business-ops-db-check.mjs` | **PASS** (`ALL BUSINESS OPS DB CHECKS PASSED`) |
| Typecheck | `npx tsc --noEmit` | **PASS** |
| Build Next 16.4.3 (Turbopack) | `node scripts/localization-sections.mjs && npx next build` | **PASS** (14 rutas `business/operations`) |
| Playwright anónimo · desktop / Pixel 7 / Galaxy Tab S4 (24 casos) | `npx playwright test --config=playwright.business-ops.config.mjs` | **PASS** 24 · evidencia `reports/business-operations/e2e.json` |
| Playwright autenticado (15 casos: navegación móvil sin desbordamiento, flujo Handoff, CSV, aislamiento entre orgs, restricciones de colaborador) | ídem con `BUSINESS_OPS_QA_*` | **BLOCKED**: no existe entorno QA con la migración aplicada ni sesiones sintéticas |
| GitHub Actions | `.github/workflows/business-operations.yml` | Definido; se ejecutará al abrir PR (sin ejecución registrada aún) |

No se usó el laboratorio Nara QA E2E (PR #385) ni el desarrollo Detroid (PR #262).

## Migraciones

- `supabase/migrations/20261104100000_business_ops_foundation.sql` — 18 tablas `business_ops_*`, RLS en todas, triggers de guarda/auditoría/eventos, RPCs (`start_workflow`, `start_onboarding`, `scan_alerts`, `record_coverage_risk`, `directory`).
- `supabase/migrations/20261104100100_business_ops_storage.sql` — bucket privado `business-ops` (sin políticas para clientes).
- Ninguna tabla compartida alterada. **No aplicadas** a ningún entorno.

## Módulos

Criterio de %: 60 % backend+RLS+pruebas BD, 25 % UI funcional, 15 % E2E autenticado en QA. Todo lo implementado está verificado localmente; el 15 % restante está BLOCKED.

### F1.1 Handoff — IMPLEMENTED · 85 %
- Hecho: expedientes; responsable saliente/entrante y departamentos; historial; compromisos con fecha; checklist; archivos autorizados (firma binaria, bucket privado, URL firmada 60 s); envío → recepción confirmada / rechazo / incompleta con motivo obligatorio → reenvío; cierre bloqueado con pendientes; estados terminales inmutables; plazos y alertas de vencimiento; notificaciones; comentarios; auditoría; reporte CSV con tiempos de recepción/cierre; inicio desde Coverage (transferencia de conocimiento).
- Pendiente: E2E autenticado en QA.

### F1.2 Operations — IMPLEMENTED · 85 %
- Hecho: plantillas reutilizables; instanciación atómica; tareas y subtareas; responsables; dependencias (validación de organización y ciclos); aprobaciones por líder distinto del responsable; prioridades; estados; fechas límite; bloqueo con motivo; escalación idempotente diaria; notificaciones; comentarios y adjuntos; cumplimiento en plazo; cierre automático del proceso; auditoría; CSV.
- Pendiente: E2E autenticado; edición de plantillas existentes (hoy se crean nuevas).

### F1.3 Knowledge — IMPLEMENTED · 85 %
- Hecho: procedimientos, artículos, guías por puesto; departamento; versionado automático; aprobación editorial (el autor no autopublica salvo owner/admin); búsqueda full-text; visibilidad organización/líderes; relacionados; fecha de revisión y detección de obsoletos; vínculo con plantillas de proceso y puestos críticos; adaptador Nara `business-ops-knowledge/1` + endpoint.
- Pendiente: E2E autenticado; conexión real con Nara (cuando exista versión certificada).

### F1.5 Onboarding — IMPLEMENTED · 85 %
- Hecho: plantillas por puesto (reutiliza `learning_position_key`); tareas por fase día 1/30/60/90; responsables RH/TI/líder/colaborador; herramientas y documentos de bienvenida; evidencias obligatorias; progreso por persona y fase; alertas de vencidas; confirmación de integración (líder ≠ colaborador, todas las tareas completas); CSV.
- Pendiente: E2E autenticado; unificación con `onboarding_milestone_confirmations` (INTEGRATION #6).

### F1.6 Coverage — IMPLEMENTED · 85 %
- Hecho: mapa de puestos críticos; titulares; suplentes (validados como miembros); competencias; procesos; planes de sustitución; conocimiento vinculado; ausencias (sólo fechas/tipo); riesgos (sin suplente, todos ausentes, sin plan, sin conocimiento) con nivel; alertas `coverage.risk.detected` deduplicadas; dashboard; CSV. Nunca modifica membresías ni asignaciones.
- Pendiente: E2E autenticado.

### F1.4 Team Pulse — IMPLEMENTED · 85 %
- Hecho: dashboard de líder; carga ponderada; pendientes, vencidas, bloqueadas, handoffs y onboarding por colaborador; ausencias registradas; alertas de sobrecarga (umbral configurable por admin); recomendaciones que requieren autorización; redistribución auditada; cortes históricos calculados en servidor y comparativos. Sin cifras inventadas (estado "sin datos"), sin inferencias emocionales/médicas.
- Pendiente: E2E autenticado.

## Bloqueos

1. **QA Supabase**: aplicar ambas migraciones en un proyecto QA y crear dos organizaciones sintéticas con sesiones `lead` y `learner` para ejecutar los 15 casos autenticados (`BUSINESS_OPS_QA_URL`, `BUSINESS_OPS_QA_ORG`, `BUSINESS_OPS_QA_FOREIGN_ORG`, `BUSINESS_OPS_QA_LEAD_STATE`, `BUSINESS_OPS_QA_MEMBER_STATE`). Requiere autorización.
2. PR: el conector de GitHub no estuvo disponible en esta sesión; el PR DRAFT debe abrirse cuando se autorice/esté disponible.

## Riesgos de integración

Ver [INTEGRATION.md](./INTEGRATION.md): navegación global, notificaciones globales, cron de alertas, CI global, directorio de miembros, onboarding existente, traducciones pt/fr, transporte del outbox hacia BI.
