# Garciloga Evolution · Corte 20 — Segunda aprobación de incorporación empresarial

**PR #293 DRAFT · Rama `feat/garciloga-evolution-master` · 29 de octubre de 2026.**

## Instrucción vigente

El propietario pidió expresamente **continuar la implementación y dejar QA/E2E al final**. No ejecutar comprobadores, PostgreSQL, Next build, GitHub Actions ni Supabase remoto como requisito para la siguiente entrega de código; la certificación integral será una fase separada. Este corte **no acredita PASS funcional**, aunque prepara sus contratos de prueba.

## Flujo de incorporación diseñado

El flujo de importación ya ofrece:

1. CSV validado y previsualización sin escrituras.
2. Preparación de una intención de lote e **independiente primera aprobación del contenido** (F4-02).
3. Staging canónico y vínculo privado por `external_employee_id`, `team_id`, `position_key`, sin cuentas ni invitaciones (F4-03).
4. **Nueva segunda aprobación** del plan de incorporación de los registros ya preparados: preparar revisión, aprobar, rechazar o anular; con estado, revisión CAS, UUID idempotente y auditoría inmutable.
5. **FUTURO, NO IMPLEMENTADO EN ESTE CORTE:** revisión QA final, habilitación controlada y proceso independiente de colas/invitaciones, aceptación de cuenta, asignación de ruta de aprendizaje y control empresarial de cupos. No se han implementado ni activado como parte de esta segunda aprobación.

El paso 4 **no** concede invitaciones, cuentas Auth, membresías, roles, títulos, certificaciones, acceso a cursos ni derechos de contratación. No se introdujo un ejecutor de altas ni una segunda vía de invitaciones. La tabla privada de vínculos contiene una propuesta de posición profesional, no una asignación efectiva.

## SQL borrador, no desplegado

Nuevo archivo `docs/garciloga-evolution/sql/import_handoff_review_staging.sql`:

- Preflight que exige primero las tablas/batch y el RPC del puente de F4-03.
- Tablas privadas `evolution_import_handoffs` y `evolution_import_handoff_audit`, con RLS y REVOKE de permisos directos a `anon` y `authenticated`. El historial reutiliza el trigger inmutable de auditoría existente.
- `evolution_handoff_snapshot`: exige lote en `staged`, filas canónicas presentes, exactamente tantos vínculos como filas, equipo coincidente, rol `learner`, todas las filas aún `pending` y ninguna invitación asociada. Calcula un digest SHA256 de la vinculación completa para detectar cambios posteriores; ese digest no se entrega al cliente.
- `evolution_import_handoff_prepare`: autentica de nuevo al actor owner/admin activo de la misma organización, crea revisión 1 `pending_review` y un evento inmutable de preparación. Reintentos con el mismo `actionId` no generan nuevas operaciones.
- `evolution_import_handoff_decide`: decisión separada `approve`, `reject` o `void`, con `expected_revision` y validación del snapshot en el momento de decidir. Las transiciones solo admiten `pending_review → approved_for_future_activation` o `rejected`; desde la aprobación puede pasar a `voided`. Bloquea decisiones con lotes revertidos, en cola o modificados.
- `evolution_import_handoff_read`: expone solo `batchId`, estado, revisión, recuento y `reviewValid`; tras un rollback o cambio en las filas la aprobación deja de ser válida para cualquier uso posterior.
- Los bloqueos transaccionales siguen el orden **organización → batch original → staging canónico → revisión**, reduciendo interbloqueos frente a la importación. No hay escritura en `auth.users`, `organization_memberships`, colas de invitación ni asignaciones educativas.
- RPCs de lectura/escritura solo para `service_role`, detrás del backend con sesión fresca. Todas las definiciones y revocaciones se publican en una transacción.
- `import_handoff_review_rollback_staging.sql`: guion de reversión del esquema **solo en laboratorio local** que se niega a eliminar tablas si existe una sola revisión o evento auditado.

## API y experiencia administrativa

- `app/api/evolution/import-handoff/route.ts`: GET estado de revisión y POST de preparación/decisión. Validación de `batchId`, `organizationId`, `actionId`, transiciones/revisiones, origen de solicitud, JSON pequeño, rate-limit y pertenencia activa owner/admin. Para escritura usa RPC privilegiado exclusivamente desde el servidor, con `p_actor` sacado de `workspaceUser()`; nunca de los datos del navegador. Respuesta sin CSV, emails o claves externas.
- **Cuatro banderas independientes apagadas por defecto**: F4 sandbox, `GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL`, `GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES`, `GARCILOGA_EVOLUTION_IMPORT_HANDOFF_REVIEW`. La cuarta no altera las anteriores.
- `app/evolution/import-preview/import-handoff-client.tsx`: tarjeta de «Incorporación · segunda autorización» en el panel Orbit X; se muestra únicamente en un lote `staged` y cuando la cuarta bandera está activa. Precisa confirmación explícita; no interpreta conocer un UUID como aprobación. El identificador de operación se reutiliza tras una respuesta perdida; consulta al servidor después de cada decisión.
- El texto de la interfaz distingue entre **aprobar el plan futuro** y activar personal; se muestran expresamente **Activaciones: 0 · Invitaciones: 0 · Asignaciones profesionales efectivas: 0**.
- `page.tsx` e `import-lifecycle-client.tsx` pasan el cuarto permiso únicamente cuando está habilitado el staging.
- Un lote revertido no queda habilitado por una revisión histórica: `reviewValid` es `false`; cualquier futura lógica de ejecución deberá revalidar el snapshot **en su propia transacción**, nunca confiar solo en el estado del plan.

## QA diferido, pruebas preparadas

Se creó `tests/evolution-import-handoff-contract.test.mjs` con **9 contratos autorados, NO ejecutados** y se extendió el comprobador de la migración empresarial canónica real para preparar, aprobar, anular, revisar idempotencia y demostrar que el rollback invalida la aprobación. La suite queda integrada en `scripts/evolution-import-batch-docker.ps1` para el gate final.

**No se ejecutó QA, E2E, PostgreSQL, builds ni una migración remota en este corte.** No debe afirmarse que los nuevos contratos o la integración con la base real estén certificados. Quedan pendientes la revisión del esquema completo, RLS multiempresa, CAS con concurrencia, sesiones/role revocation, cambios de cupo, expiración, visual PC/Android, integración Next y control de futura activación.

## Avance

**11/25 hitos completos = 44% (+0 puntos completados), 8 hitos parciales.** Se amplió F4-04/F4-05 en código sin cerrarlos, pues su definición incluye integración funcional y validaciones pendientes. No hay merge, deploy, alta, invitación, Stripe, Supabase remoto ni cobro de Actions.
