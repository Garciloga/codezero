# Garciloga Business Intelligence & Services — PROGRESS

Base SHA: `b6011eb` · Evidencia QA registrada sobre: `4d5efb7` · Rama: `ccr-ff417e4b-6p6e53` · Fecha: 2026-11-01

Estados: **IMPLEMENTED** (código + persistencia + UI) · **QA PASSED** (suites automáticas en verde) · **READY FOR RELEASE** (QA E2E con navegador autenticado + revisión) · **DEPLOYED** (producción). Ningún módulo está READY FOR RELEASE ni DEPLOYED: la migración no se ha aplicado a ningún entorno Supabase y no hay E2E autenticado.

Metodología del %: 10 criterios de finalización (backend, persistencia, UI, seguridad, validación, docs, pruebas, build, E2E, sin regresiones) × 10 % cada uno.

## Fundamentos (I2)
- Contrato V1 (`domain/contract.ts`): contexto `organizationId, actorId, roles, capabilities, locale, correlationId` resuelto en servidor; eventos V1 y 6 tipos propios; adaptadores de Frente 1 inertes.
- Migración `20261104100000_business_intel_foundation.sql`: 20 tablas `business_intel_*`, RLS en todas, sin escrituras directas de clientes, auditoría append-only, outbox de eventos no despachable, retención configurable, control de exportaciones por rol.
- API única `POST /api/business-intel/{org}` (CSRF de origen, límite de tamaño, rate limit, capacidad por acción, auditoría) y `GET /api/business-intel/{org}/export?module=` (CSV con protección de inyección, auditado).

## Resultados QA (evidencia)
| Suite | Comando | Resultado |
|---|---|---|
| Contrato/seguridad/aislamiento estático | `node --experimental-strip-types --test tests/business-intel-contract.test.mjs` | PASS |
| Quality / Health / Talent / Process / Voice / Services | `node --experimental-strip-types --test tests/business-intel-*.test.mjs` (29 pruebas) | PASS |
| RLS y multiempresa (Postgres PGlite) | `node scripts/business-intel-db-check.mjs` (6 verificaciones) | PASS |
| Typecheck | `npx tsc --noEmit` | PASS |
| Build | `next build` (tras `node scripts/localization-sections.mjs`, que el prebuild genera) | PASS — 5 rutas nuevas compiladas |
| E2E navegador autenticado + responsive | Playwright contra Supabase QA | BLOCKED (sin entorno QA con la migración aplicada) |

## Módulos

### F2.6 Business Services — IMPLEMENTED · QA PASSED (dominio + RLS) — 80 %
- Implementado: catálogo de 8 servicios, solicitud con diagnóstico inicial, cotización en centavos con alcance/descuento acotados, aprobación por persona distinta al cotizador, máquina de estados (solicitud→diagnóstico→cotizado→aprobado→ejecución→entregado→cerrado), hitos/entregables/reportes con documentos https, avance y vencidos, evaluación de satisfacción y solicitud de renovación, acciones de seguimiento.
- Pendiente: carga de archivos a Storage (hoy enlaces https), notificaciones, E2E.
- Riesgos: ninguna facturación activa (por diseño). Dependencias: propuesta 6.

### F2.1 Quality — IMPLEMENTED · QA PASSED — 80 %
- Implementado: plantillas configurables con ponderaciones y criterios críticos, auditoría de tickets/conversaciones (conversación exige autorización registrada, también en BD), evidencias, puntaje explicable con N/A, historial, apelación por la persona evaluada y revisión por persona distinta al auditor, análisis de errores, tendencia por equipo/mes, acciones correctivas, exportación.
- Pendiente: vinculación automática con Academia (propuesta 5), edición/versionado de plantillas, E2E.

### F2.5 Voice — IMPLEMENTED · QA PASSED — 80 %
- Implementado: feedback/encuestas/comentarios/solicitudes, clasificación por reglas configurables (sin IA, sin acentos, palabra completa, sin regex inyectable) y manual, vínculo a cuentas y tickets, triage de estados, priorización explicable, tendencias mensuales, panel de oportunidades, acciones, exportación. Learners sólo ven sus propios envíos.
- Pendiente: encuestas con preguntas estructuradas, E2E.

### F2.2 Customer Health — IMPLEMENTED · QA PASSED — 80 %
- Implementado: cuentas, incidencias, compromisos, relación, satisfacción, renovación, Account Manager, puntuación de riesgo por reglas con factores visibles y cobertura de datos (sin imputar; <60 % → "datos insuficientes"), snapshots históricos, alertas, planes de recuperación (acciones), dashboard, exportación.
- Pendiente: indicadores configurables por organización en UI (el dominio ya acepta indicadores), E2E.
- No se declaran capacidades predictivas.

### F2.4 Process Intelligence — IMPLEMENTED · QA PASSED — 80 %
- Implementado: procesos, métricas manuales e importación CSV validada (rechazo total ante fila inválida), etapas y cuellos de botella, incidencias repetitivas, causas raíz, mejoras con responsable/base/resultado, comparación antes/después, evento `process.improvement.completed`, adaptador de Operations inerte.
- Pendiente: gráficas temporales interactivas, conexión real al Frente 1 (propuesta 2), E2E.

### F2.3 Talent Match — IMPLEMENTED · QA PASSED — 80 %
- Implementado: perfiles con competencias de Garciloga Skills (niveles 0-4), puestos y proyectos con requisitos, ajuste y brechas explicables (esenciales primero), preparación, autorización de movilidad obligatoria, revisión humana registrada (sin decisiones automáticas), historial, panel empresarial.
- Pendiente: lectura automática de evidencias de competencias existentes (`competency_evidence`) en lugar de autodeclaración/registro por líder, E2E.

## Build
PASS. Nota: `next build` sin el `prebuild` falla por JSON de localización no generados (preexistente, ajeno a este frente).

## Próximo incremento
1. Aplicar la migración en un proyecto Supabase QA aislado (no producción) y ejecutar E2E Playwright autenticado por rol (owner, manager, learner, otra empresa).
2. Lectura de evidencias de competencias reales para Talent Match.
3. Gráficas interactivas de tendencias y filtros por fecha/equipo.
4. Internacionalización (hoy la UI está en español; contrato incluye `locale`).

## Integrado desde `feat/business-intelligence-parallel-20261101` (PR #395)
Cotizador provisional de precios MXN por módulo/licencia (`lib/business-intelligence/pricing.ts`, 4 pruebas). Son hipótesis de producto, **no precios comerciales activos**; no se conecta a checkout ni a Stripe.
