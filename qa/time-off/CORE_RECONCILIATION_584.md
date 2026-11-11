# Conciliación técnica: núcleo #584 + complemento #600

**Revisado:** 2026-11-05. **Destino:** Garciloga/codezero / main.
**Resultado:** integración funcional todavía BLOQUEADA; reconciliación del alcance y riesgo completada, no se ha alterado producción.

## Evidencia del repositorio

- PR [#584](https://github.com/Garciloga/codezero/pull/584): abierto, DRAFT; rama `feat/time-off-immutable-ledger-20261105`, commit `de44e1bd15fc560f7902394ebb496532b5dfc0d4`.
- Comparación de dicha rama contra main `4215818ea4982627a6138c2d767df9fb37c527c9`: **301 commits por delante, 137 por detrás**. NO es una reconciliación lista para fusionar. La contabilidad y los contratos de seguridad deben preservar cambios más recientes de main.
- PR [#600](https://github.com/Garciloga/codezero/pull/600): snapshots aislados de QA; no expone ningún endpoint comercial, no ejecuta DDL; no reemplaza la integración del #584.
- Hay 35 definiciones RPC QA bajo `qa/time-off/sql/*.snapshot.sql`, SIN las tablas, constraints, políticas RLS ni funciones privadas completas. **No ejecutar como migraciones**.

## Clasificación de migraciones del núcleo #584

1. `20261109090000`–`20261109092700`: núcleo Time Off, ledger, seguridad, asistencia, aprobaciones, intervalos y devengos. **Candidatas a rebase y revalidación una por una**, no aprobadas para producción.
2. **`20261109092800`–`20261109093900`**: conciliación con handoff, contratos y evidencias ligados a **nómina**. **Exclusión por alcance comercial**, con riesgo de dependencias en migraciones posteriores. No copiar en bloque.
3. `20261109094000`–`20261109095100`: cambio de supervisor, festivos, notificaciones, delegaciones, cambios de turnos. **Revisar dependencias SQL con las migraciones omitidas**, especialmente cualquier referencia a tablas/funciones creadas en 928–939.
4. Las 35 funciones `qa_leave_*` adicionales son una instantánea **del laboratorio**, no constituyen por sí solas migraciones para main ni deben desplegarse con el proyecto Supabase QA incrustado.

## Arquitectura comercial segura para integración definitiva

- Core Time Off del PR #584 en el sistema real de autenticación y roles del repositorio; ACL por empresa y segregación propietario/admin/leader/empleado.
- Sin `/api/v1/leave/payroll/*` habilitado. No activar nómina, handoff ni ajustes de dinero.
- Migraciones reconstruidas a partir del core, sin nómina, con FK/RLS/grants/triggers, verificadas con `BEGIN/ROLLBACK` y pruebas en Supabase QA descartable.
- Fuentes Deno del #600 renombradas a `*.ts.snapshot` porque **tsconfig.json de main incluye `**/*.ts`** y de otro modo `tsc --noEmit` intentaría compilarlas sin tipos de Deno. Esta corrección no ejecuta ni modifica los servicios activos de QA.
- Los JWT emitidos por QA no se mezclan con producción. Evitar URL de QA en rutas de cliente.
- Evidencia clínica solo privada; el escáner ClamAV debe estar **operativo de verdad** para descargar/aceptar; política de retención/ARCO definida antes de purga.
- Correcciones retroactivas de aprobación dual no contabilizan automáticamente unidades o dinero.

## Gates de verificación y estado conocido

| Gate | Estado |
| --- | --- |
| PR #600 cambios aislados y tipos Deno excluidos | Preparado para verificación |
| Source QA y 35 RPC exportadas | SÍ |
| Pruebas SQL transaccionales reserva/restitución QA | PASS en laboratorio anterior (rollback) |
| Autorización autenticada multitenant de extremo a extremo | NOT RUN |
| Build y typecheck del código funcional integrado | NOT RUN |
| Dependencias SQL sin nómina reconciliadas | PENDIENTE |
| Antivirus real para evidencias médicas | PENDIENTE |
| GitHub CI del PR #600 | FAILURE observado; los jobs no devolvieron pasos ni logs (también falla en main), causa indeterminada |
| Merge a main | NO |
| Despliegue producción | NO |

**NO fusionar ni activar para clientes** antes de reconciliar los cambios funcionales del #584 con main y confirmar permisos, saldos y migraciones. Las pruebas E2E completas siguen siendo no bloqueantes automáticamente según política vigente, pero ello no exime los checks de seguridad y contabilidad.

## Candidata SQL de separación del tramo 928 (sin nómina)

Se extrajo del SQL original del #584 la parte de `leave_reconciliation_hr_decisions`, su auditoría inmutable, la fuente de evidencia y la función de revisión. La candidata está en `qa/time-off/migration-candidates/0001_nonpayroll_hr_review.sql`, **fuera de `supabase/migrations` y sin aplicar a ningún entorno**.

Se retiraron de la candidata las tablas de handoff de nómina, la consulta de periodos de nómina y la creación de borradores de pago. La operación devuelve `noPayroll: true` y usa `SECURITY INVOKER` solo con `service_role`, pero **necesita pruebas de schema/RLS y revisiones contra las migraciones 900–927**. Las migraciones 930–931 también redefinen la función original, así que **no deben migrarse después sin separar nuevamente el código de nómina**. No representa aún una migración final.
