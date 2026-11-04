# Garciloga Business Operations — Frente 1

Seis módulos operativos empresariales, encapsulados y autónomos respecto del Frente 2 (Business Intelligence & Services).

## O1 · Auditoría de arquitectura (resultado)

| Área | Hallazgo | Decisión |
|---|---|---|
| Framework | Next.js 16.4 App Router (`params` como `Promise`), TypeScript estricto, sin `src/` | Código en `lib/business-operations/` (equivalente real de `src/features/…`) y rutas en `app/business/operations/[organizationId]/` |
| Datos | Supabase; `organizations`, `organization_memberships` (roles `owner/admin/manager/supervisor/learner`, `reports_to`, `learning_position_key`) | Se **leen** mediante funciones `security definer` acotadas; no se alteran |
| Contexto | `companyContext(org)` valida sesión + membresía activa con RLS | `opsContext()` lo reutiliza y construye `BusinessContextV1` en servidor |
| Pruebas BD | Patrón existente PGlite (`scripts/*-db-check.mjs`) | `scripts/business-ops-db-check.mjs` |
| i18n | `localeContext()` + `Locale` (`es/en/pt/fr`) | Catálogo local `lib/business-operations/i18n.ts` sobre el locale del sistema |
| Tema | `html[data-appearance="dark"]`, paleta menta Garciloga | CSS Module local; sin tocar CSS global |
| Archivos | Patrón `finance-documents` (firma binaria + bucket privado + URL firmada 60 s) | Reutiliza `sniffDocument/safeName`; bucket propio `business-ops` |
| Notificaciones | Sistema existente acoplado a Academy/email | Bandeja local `business_ops_notifications` + adaptador (integración posterior) |
| Onboarding previo | `onboarding_milestone_confirmations` (People Development) | No se modifica; Onboarding F1.5 es un flujo operativo distinto (RH/TI/evidencias). Unificar en integración |
| BI (Frente 2) | `lib/business-intelligence/`, `/bi/[org]` | Sin imports ni dependencias; sólo contrato V1 local |

**Orden ajustado:** Team Pulse (O8) y Coverage (O7) dependen de tareas, transferencias, onboarding y ausencias; por eso la migración fundacional crea todas las tablas a la vez (una sola revisión de RLS) y los módulos se implementaron en el orden O3→O8 sobre esa base.

## Rutas

| Módulo | Ruta |
|---|---|
| Resumen + notificaciones | `/business/operations/{org}` |
| F1.1 Handoff | `/business/operations/{org}/handoff`, `/handoff/{id}` |
| F1.2 Operations | `/business/operations/{org}/processes`, `/processes/{workflowId}` |
| F1.3 Knowledge | `/business/operations/{org}/knowledge`, `/knowledge/{id}` |
| F1.5 Onboarding | `/business/operations/{org}/onboarding`, `/onboarding/{id}` |
| F1.6 Coverage | `/business/operations/{org}/coverage` |
| F1.4 Team Pulse | `/business/operations/{org}/pulse` (líderes) |
| Archivos | `POST/GET /api/business/operations/{org}/files` |
| Reportes CSV | `GET /api/business/operations/{org}/reports?module=handoff|operations|onboarding|coverage` |
| Adaptador Nara | `GET /api/business/operations/{org}/knowledge?q=` |

La navegación es local al Frente 1; la incorporación a la navegación global queda para la fase de integración.

## Seguridad

- La URL sólo **selecciona** organización; la autoridad se resuelve con `auth.uid()` en la BD y `companyContext` en servidor. Nunca se aceptan rol/organización enviados por el cliente.
- Todas las escrituras usan la sesión del usuario (RLS). El cliente admin sólo se usa para Storage tras verificar visibilidad con RLS.
- Reglas de negocio autoritativas en triggers (`business_ops_*_guard`): transiciones, quién puede ejecutarlas, dependencias, aprobaciones, evidencias, bloqueos de estados terminales, validación de pertenencia a la organización y llaves foráneas compuestas `(id, organization_id)`.
- Auditoría automática (`business_ops_audit`), sólo lectura para líderes.
- Team Pulse no registra ni infiere emociones, salud ni rasgos sensibles. Ausencias: sólo fechas y tipo genérico.
- Coverage y Team Pulse **recomiendan**; la redistribución exige acción explícita de un líder y queda auditada.

Ver también: [CONTRACT_V1.md](./CONTRACT_V1.md), [PROGRESS.md](./PROGRESS.md), [INTEGRATION.md](./INTEGRATION.md).
