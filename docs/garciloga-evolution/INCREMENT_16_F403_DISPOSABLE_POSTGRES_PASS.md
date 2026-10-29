# Garciloga Evolution · Corte 16 — puente F4-03 PostgreSQL local PASS

**Evidencia:** captura de Windows PowerShell aportada por el usuario en la conversación el 29 de octubre de 2026. La ejecución fue realizada por el usuario en su PC, no por CI ni por el asistente.

## Resultado literal visible en la consola

```text
# tests 20
# pass 20
# fail 0
# cancelled 0
# skipped 0
EVOLUTION_F4_STAGE_BRIDGE: PASS (canonical staged exactly once, learner only, prequeue rollback, no privileged RPC access)
NOTE: Canonical importer is a local TEST STUB; full actual migration integration/RLS remains NOT TESTED.
EVOLUTION IMPORT: PRUEBAS COMPLETADAS (incluida idempotencia)
Contenedor PostgreSQL temporal eliminado.
```

## Cobertura confirmada

El comprobador `scripts/evolution-import-stage-disposable-check.mjs` pasó en PostgreSQL 17 descartable con un **stub local de `stage_company_import`**, no con la migración canónica completa. Su salida de PASS se emite después de comprobar las siguientes propiedades de ese entorno de prueba:

1. Staging canónico exactamente una vez al repetir la misma acción; dos filas y rol exclusivamente `learner`.
2. Comprobación de huella del payload aprobado antes de preparar el lote; rechazo de alteraciones.
3. Rechazo de un actor no autorizado; bloqueo de la ejecución de la función privilegiada para el rol `authenticated`.
4. Reversión de staging solo con todas las filas `pending` y sin invitaciones; replay de reversión seguro y auditoría de transiciones.
5. Rechazo de reversión cuando una fila ya fue marcada `queued`.
6. El lanzador Docker utilizó `&&` para exigir el PASS de los tests previos de contratos e idempotencia antes de llegar a la etapa F4-03.
7. El contenedor PostgreSQL temporal fue eliminado al finalizar.

## Límite de la certificación

**Este PASS no prueba la integración con las tablas/RPC reales de Garciloga** presentes en `supabase/migrations/20261021113000_deferred_company_import.sql`, ni las validaciones RLS/multiempresa reales, los contratos de asientos bajo carga, colas de entrega, leases, workers, flujos de invitaciones, reconciliación de `teamCode` versus nombre de equipo, ni la API Next/Supabase desplegada en QA.

La fase F4-03 es **solo preparación transaccional de registros pendientes**, y deliberadamente no envía correos, crea cuentas Auth, añade membresías ni otorga roles. El rollback no puede deshacer invitaciones enviadas o altas reales.

**F4-03 continúa PARCIAL** hasta pruebas contra la migración empresarial real y certificación QA. No se trasladará el SQL de `docs/` a `supabase/migrations/` ni se activarán las tres banderas de escritura sin cerrar esos controles.

## Avance

- Evolution: **11/25 hitos completos = 44%**, +0 puntos de hito desde el corte anterior, **8 hitos parciales**.
- F4: **2/5 terminados = 40%**; F4-03 es parcial con **gate de PostgreSQL local (stub) aprobado**.
- PR #293 sigue DRAFT, sin fusionar ni desplegar; Supabase remoto, Stripe y producción intactos.
