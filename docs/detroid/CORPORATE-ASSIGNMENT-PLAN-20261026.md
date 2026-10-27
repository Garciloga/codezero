# Detroid — Planificación de asignaciones empresariales (G17/E5, candidato puro)

Fecha: 26 de octubre de 2026. Complemento aislado del PR #268 (base `detroid`, PR #262). No fusionado, no conectado a la aplicación ni desplegado.

## Alcance

- `lib/detroid/corporate-assignment-plan.ts`: función pura `planCorporateAssignments()`.
- `tests/detroid-corporate-assignment-plan.test.mjs`: diez pruebas Node.
- `docs/detroid/CORPORATE-ASSIGNMENT-PLAN-20261026.md`: contrato y límites de integración.

**No** crea otro motor de escenarios, academia, certificación, evaluaciones, permisos, tabla SQL ni escritura por sí solo. El `attempt-service` actual y `supabase-attempt-repository` siguen siendo personales; los casos empresariales NO quedan disponibles todavía.

## Política de preasignación

1. El actor debe estar activo, pertenecer a la organización exacta y tener permiso confiable `canAssign`, resuelto desde el servidor. El dato de la llamada no constituye autenticación ni autorización.
2. Solo puede asignarse una versión **publicada** de un escenario de la misma organización, con digest sellado y marca temporal válida de publicación. Borradores y versiones archivadas quedan excluidos de nuevas asignaciones.
3. Cada destinatario se recupera desde la lista *completa y activa* del equipo autorizado del tenant actual. Miembros inactivos, inhabilitados, externos u otros equipos se deniegan sin revelar su identidad en mensajes de error. No se permite mezclar miembros de otras organizaciones en una misma instantánea.
4. La operación tiene un máximo de 200 destinatarios. Valida unicidad de participantes, roster y ledger de asignaciones; no admite duplicados.
5. Los eventos existentes `active`/`completed` no se duplican. Los `revoked` **no** se reactivan automáticamente: se reporta la cantidad que requiere revisión manual. Si una campaña ya contiene un participante con otra versión del escenario se bloquea todo el lote. La clave de idempotencia por destinatario deriva de `organización:campaña:usuario` y requiere índice único real en BD.
6. El calendario usa timestamps UTC ISO con milisegundos. El inicio no puede anteceder a la publicación y el vencimiento (si existe) debe ser posterior al inicio.
7. La salida está ordenada de modo determinista y contiene operaciones propuestas para insertar con transacción, pero `grantsAccess=false` y `requiresAtomicWrite=true`: **no escribe, inscribe, habilita acceso, acredita competencias ni envía notificaciones**.

## Obligaciones de Codex para integración posterior

- Respetar los cuatro frentes: estos tres archivos son el alcance exclusivo del nuevo bloque. Comparar HEAD de los PR #262/#268 y validar que no exista otro módulo de asignaciones corporativas antes de integrar.
- Reutilizar autorizaciones de membresía y publicación reales; nunca aceptar `members`, `actor`, `scenario.state` o `existing` desde JSON del cliente. Obtenerlos en una transacción o instantánea consistente con verificación en escritura.
- Crear en QA **solo tras reconciliar migraciones y tablas existentes**, clave única `(organization_id, campaign_id, user_id)` y constraints a escenario/versión inmutable. Insertar en una transacción `INSERT ... ON CONFLICT` con comprobación semántica del destino y de la revisión; el resultado puro no impide carreras entre conexiones.
- Comprobar nuevamente membresía, permisos, publicación y vigencia de la asignación al *abrir* cada intento y en cada operación. Una asignación NO sustituye Auth/JWT/RLS, licencias/planes, elegibilidad académica ni autorización de evidencias.
- Documentar el tratamiento de reasignaciones, miembros que cambian de equipo, campañas retiradas, reversión, auditoría/outbox y notificaciones deduplicadas. No publicar métricas individuales, clasificación de empleados ni prometer certificar desempeño a partir de decisiones simuladas.

## Verificación

En entorno local Node v22.16.0: `node --experimental-strip-types --test tests/detroid-corporate-assignment-plan.test.mjs`: **10/10 PASS**. `tsc --noEmit --strict --target ES2022 --module nodenext --moduleResolution nodenext --skipLibCheck lib/detroid/corporate-assignment-plan.ts`: **PASS**. Estas pruebas son **aisladas**; TypeScript global, build Next.js, suites Detroid/Academia, CI y pruebas PostgreSQL/Auth/RLS/E2E/Android: **NOT RUN** para este bloque.

PR #262 y #268 permanecen OPEN/DRAFT. No deploy, no merge, no Stripe ni APK. Progreso base Detroid D1–D14 permanece **27%** estimado; ampliado N/D hasta inventario y validación integrada.
