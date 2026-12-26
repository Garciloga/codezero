# F5 · Soporte y Customer Operations

Estado: **integrado en la rama de entrega, desplegable solo después de aplicar una migración**. Pruebas E2E/QA al final (propietario).

Origen: `workstream/support-operations` (`677c158`, que ya contiene `draft/w5-support-integration-qa-20261015` y `draft/support-evidence-sql-repair-20261015`). La rama `draft/support-full-ticket-lifecycle-20261013` es una línea anterior más amplia y **no** se integró.

## Requisito antes de desplegar (obligatorio)

Aplicar `supabase/migrations/20261015120000_support_ticket_module_evidence.sql`, primero en `garciloga-qa` y después en producción.

Verificado en modo solo lectura el 20/oct/2026: ni producción ni QA tienen todavía `support_tickets.affected_module` / `evidence_path` ni el bucket privado `support-ticket-evidence`. Sin esta migración, con el código nuevo:
- `/help/tickets/[id]` (detalle del cliente) y `/admin` fallan, porque leen esas columnas.
- Adjuntar una imagen al crear un ticket falla (no existe el bucket). Los tickets de solo texto siguen funcionando, porque la RPC actual ignora los campos nuevos.

## Qué queda activo sin flags (después de la migración)

- Módulo afectado obligatorio al crear un ticket y captura opcional (PNG/JPEG/WebP ≤ 2 MB), normalizada a WebP sin metadatos y guardada en un bucket privado. Solo el dueño la descarga, vía `/api/support/tickets/[id]/evidence`.
- Reconciliación segura: si la RPC falla de forma ambigua, la imagen no se borra hasta confirmar el rollback.
- Idempotencia opcional por `request_id` en la creación.

## Funciones dormidas (solo sandbox, requieren `CODEZERO_ENVIRONMENT=sandbox` + flag + su SQL en borrador)

| Flag | Función | SQL en `docs/operations/drafts/` |
|---|---|---|
| `GARCILOGA_SUPPORT_OPERATOR_DESK` | Bandeja de operador, detalle, SLA, reportes y exportación CSV | `garciloga-support-operator-lifecycle.DRAFT.sql` |
| `GARCILOGA_SUPPORT_CUSTOMER_STATE` | Cliente cierra/reabre su ticket | `garciloga-support-customer-state.DRAFT.sql` |
| `GARCILOGA_SUPPORT_ACTION_IDEMPOTENCY` | Respuestas y acciones idempotentes | `garciloga-support-action-idempotency.DRAFT.sql` |
| `GARCILOGA_SUPPORT_EVIDENCE_JOURNAL` | Diario de cargas previo a Storage | `garciloga-support-evidence-journal.DRAFT.sql` |
| `GARCILOGA_SUPPORT_EVIDENCE_PAGES` | Revisión paginada del diario | `garciloga-support-evidence-pagination.DRAFT.sql` |
| `GARCILOGA_SUPPORT_EVIDENCE_VERIFY` | Verificación de metadatos en Storage | — |
| `GARCILOGA_SUPPORT_EVIDENCE_REVIEWS` | Bitácora append-only de revisiones | `garciloga-support-evidence-review-events.DRAFT.sql` |

Para llevar cualquiera a producción: convertir su SQL en migración, ensayarla en QA y cambiar el gate `sandbox` por uno de producción (mismo patrón que `notificationEmailProductionEnabled` en F8).

## Correcciones hechas al integrar

La rama original no compilaba y tenía 9 pruebas en rojo:
- `app/api/support/tickets/[id]/reply/route.ts`: variable `result` declarada dos veces (error de TypeScript).
- `app/api/admin/support/evidence-review/pages/route.ts`: el estrechamiento de tipos de `snapshot` y `remainingCount` no compilaba.
- `tests/support-evidence-runtime.test.mjs`: el cargador resolvía los imports relativos desde `tests/` (8 pruebas fallaban con `MODULE_NOT_FOUND`).
- Traducciones EN/PT/FR de las pantallas de operador.

Resultado en la rama de entrega: `npm test` 731/731, typecheck y Next build PASS.

## Checklist de QA (para el final)

- Migración en QA: columnas, índice único `(user_id, client_request_id)`, bucket privado sin políticas para `anon`/`authenticated`.
- Ticket de solo texto; ticket con PNG, JPEG y WebP; rechazo de SVG, PDF, >2 MB, animado, >4096 px.
- La descarga de evidencias solo funciona para el dueño; otro usuario recibe 404.
- Reintento con el mismo `request_id` devuelve el mismo ticket y elimina la carga redundante; el mismo `request_id` con otro contenido devuelve 409.
- `/help/tickets/[id]` y `/admin` cargan con tickets antiguos (módulo `other`, sin evidencia).
- En sandbox, activar cada flag con su SQL y recorrer la bandeja, los SLA y la revisión de evidencias.
