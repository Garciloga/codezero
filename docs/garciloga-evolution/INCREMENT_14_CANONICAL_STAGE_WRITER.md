# Garciloga Evolution · Corte 14 — F4-03, staging transaccional canónico y reversión

**Estado:** implementación en código, NO aplicada a PostgreSQL remoto, NO operativa en producción. PR #293 DRAFT, basado en rama aislada.

## Reconciliación con el sistema que ya existe

Durante el desarrollo se comprobó que Garciloga ya dispone del subsistema empresarial en `supabase/migrations/20261021113000_deferred_company_import.sql` y `lib/team-import.ts`: tablas `company_import_staging` y `company_import_rows`, validaciones por organización, `stage_company_import`, `queue_company_import` y trabajadores de entrega, además de contratos y cupos por empresa. **F4-03 NO crea una segunda plataforma de invitaciones ni nuevos usuarios de Auth**; escribe en el staging ya existente cuando supera una aprobación durable de Evolution.

## Código entregado

1. `lib/future-modules/bulk-import-plan.ts`: comparte ahora `previewFingerprintPayload`, la forma canónica exacta de `JSON.stringify` que el SHA-256 de F4 ya había aprobado. Nunca se debe registrar ese payload en logs, dado que incluye correos.
2. `lib/future-modules/evolution-import-stage.ts`: contrato de dominio aislado. Valida lote aprobado/revisión 2, pertenencia al tenant, administrador activo, huella de previsualización vigente, equipos existentes y capacidad informativa. Convierte solamente a rol **learner**, sin conceder cargos ni roles a partir de `positionKey`. Reporta `writeEnabled:false` y `requiresDbCommit:true`: NO es escritor.
3. `docs/garciloga-evolution/sql/import_stage_bridge_staging.sql`: SQL **borrador, no migración aplicada**. En una sola transacción y con los bloqueos del esquema canónico:
   - Comprueba organización activa, actor owner/admin activo, aprobación vigente y revisión CAS 2.
   - Recalcula SHA-256 **dentro de PostgreSQL** sobre el payload completo, exigiendo que coincida con el compromiso aprobado. Rechaza alteraciones del contenido, cantidad de filas y equipos no identificados. No se confía en un hash enviado por cliente.
   - Bloquea el contrato de asientos activo y comprueba capacidad actual, pero **el staging no reserva asientos**. El subsistema `create_company_invitation` debe volver a comprobar cupos cuando se apruebe su puesta en cola.
   - Llama al RPC canónico `stage_company_import`, exige que se escriban todas las filas y enlaza su batchId original.
   - Registra `stage`, revisión 3, en el histórico inmutable F4. Sin envío de invitaciones, subida de CSV, creación de cuentas Auth ni modificación de membresías.
   - `evolution_import_rollback_stage` revierte el staging únicamente si TODAS las filas siguen `pending`, ninguna tiene `invitation_id` y el lote no fue puesto en cola. Registra revisión 4 y un evento de auditoría. **No elimina usuarios ni pretende revertir correos enviados**.
   - RPCs solo para `service_role` tras REVOKE público, anon y authenticated. Ningún cliente puede invocar por su cuenta la operación de escritura.
4. `app/api/evolution/import-stage/route.ts`: API POST privada con comprobación fresh-session, membresía por organización, origen, body limitado, revalidación de SHA, rate-limit y llamada privilegiada con actor derivado exclusivamente del servidor.
5. **Triple apagado independiente:** para que el endpoint sea visible deben estar activos simultáneamente `evolutionFeatureEnabled('F4')`, `GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL=1` y `GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES=1`. Las banderas nuevas están OFF por defecto.
6. `app/api/evolution/import-plan/route.ts` reconoce los estados `staged` y `rolled_back` solo en lectura.
7. `docs/garciloga-evolution/sql/import_stage_bridge_rollback_staging.sql`: reversión de esquema exclusiva de laboratorio y **prohibida si hay eventos de staging/rollback**, para no borrar evidencia.

## Límite editorial y de esquema

El CSV Evolution aporta `externalEmployeeId`, `email`, `teamCode` y `positionKey`. El sistema empresarial existente trabaja con `email`, `team` (nombre), `role`, `job_title`, etc. Para evitar falsificar datos:
- `teamCode` debe ser **exactamente el nombre de equipo ya registrado**. Si es un código externo distinto, se rechaza el lote en vez de asignarlo a un equipo incorrecto.
- `externalEmployeeId` y `positionKey` forman parte del hash aprobado, pero **no se guardan como identificador de empleado ni se convierten en puesto/rol**. Se requiere una reconciliación posterior con una columna/contrato canónico antes de prometer su uso operativo.
- Todos los registros se preparan como `learner`; la asignación de perfiles de mayor privilegio y el envío de invitaciones requieren los controles canónicos existentes y una aprobación independiente.

## Pruebas existentes y nuevas

- `tests/evolution-import-stage.test.mjs`: ocho casos de contrato puro: tenant, identidad SHA-256, roles, cupos, expiración, equipos, duplicados y reversión previa a invitaciones. **Autoradas, no ejecutadas en checkout completo aquí**.
- `tests/evolution-import-stage-contract.test.mjs`: nueve aserciones de esquema/autorización/origen/CAS/compensación. **9/9 ejecutadas en JavaScript V8 aislado con fuentes GitHub, PASS; NO DB.**
- `scripts/evolution-import-stage-disposable-check.mjs`: comprobador PostgreSQL con **fixture canónico mínimo simulado**, probado únicamente de forma sintáctica en este entorno. Cubre staging idempotente, control de roles, bloqueo de SQL directo, SHA alterado, reversión y negativa a revertir filas ya en cola. **POSTGRESQL NOT RUN**.
- `scripts/evolution-import-batch-docker.ps1`: el mismo lanzador Windows de pruebas que ya utilizó el usuario ahora incluye tests de F4-03 **después** del PASS de F4-02. El contenedor se destruye al final.

Comando desde PowerShell con Docker Desktop y la rama actualizada:

```powershell
git fetch origin feat/garciloga-evolution-master
git switch feat/garciloga-evolution-master
git pull --ff-only origin feat/garciloga-evolution-master
powershell -ExecutionPolicy Bypass -File .\scripts\evolution-import-batch-docker.ps1
```

**Importante:** la prueba SQL usa una implementación local mínima de `stage_company_import` para aislar el puente. No equivale a verificar la migración canónica real y sus políticas de QA: esa integración, concurrencia real del writer, reconciliación de equipos, asientos, leases, workers y rollback operativo siguen pendientes.

## Progreso

F4-03 queda **PARTIAL**, no DONE. Hitos completos **11/25 = 44%, +0 puntos completados**; los hitos parciales pasan a 8. F4 sigue 2/5 (40%). Sin merge, despliegue, migraciones remotas, Stripe ni activación de escritura.
