# Contrato Compartido V1 — implementación local del Frente 1

Código: `lib/business-operations/contracts.mjs` (+ `.d.mts`). Sin bus compartido.

## Contexto empresarial autorizado (`BusinessContextV1`)

`organizationId`, `actorId`, `roles`, `capabilities`, `locale`, `correlationId`.

- Construido **sólo** en servidor por `opsContext()` a partir de la membresía activa verificada (`companyContext`).
- `roles` = rol de `organization_memberships`; `capabilities` derivadas por `capabilitiesFor(role)`.
- Objeto congelado. Las capacidades son orientativas para la UI; la autoridad final es RLS + triggers.

| Capacidad | Roles |
|---|---|
| `ops.read`, `handoff.create_own`, `task.update_assigned`, `knowledge.draft`, `absence.self`, `comment.write` | todos |
| `handoff.manage`, `workflow.manage`, `task.approve`, `task.reassign`, `knowledge.publish`, `onboarding.manage`, `coverage.manage`, `pulse.read`, `audit.read`, `alerts.scan` | owner, admin, manager, supervisor |
| `events.read`, `settings.manage` | owner, admin |

## Eventos (`BusinessEventV1`)

`id`, `schemaVersion` (=1), `eventType`, `organizationId`, `resourceType`, `resourceId`, `occurredAt`, `payload`.

Persistidos en el **outbox local** `business_ops_events` por triggers `security definer` (sin permiso de inserción para clientes). Lectura: sólo owner/admin. `toContractEvent(row)` y `validateContractEvent(e)` convierten/validan.

| eventType | Emisor | payload |
|---|---|---|
| `handoff.completed` | cierre de transferencia | `fromDepartment`, `toDepartment` |
| `operations.task.completed` | tarea → `done` | `workflowId`, `priority`, `onTime` |
| `knowledge.article.published` | artículo → `published` | `version`, `kind`, `department` |
| `onboarding.completed` | confirmación de integración | `positionKey`, `startDate` |
| `coverage.risk.detected` | puesto crítico sin suplente; evaluación de líder (deduplicada 24 h) | `reason` (`no_backup`/`all_absent`/`no_plan`/`no_knowledge`), `criticality` |

Los payloads no contienen nombres, correos ni datos personales.

## Métricas externas

`createMetricsPort(provider?)`: puerto opcional para consumir métricas del Frente 2. Sin proveedor → `{available:false}`; los módulos nunca sustituyen cifras ausentes por estimaciones.

## Pendiente de revisión conjunta

- Transporte del outbox hacia BI (pull con cursor por `occurred_at,id` recomendado; nada implementado).
- Retención del outbox y del log de auditoría.
