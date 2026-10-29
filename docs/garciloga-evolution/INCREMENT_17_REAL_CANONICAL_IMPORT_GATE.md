# Garciloga Evolution · Corte 17 · Integración con migración canónica empresarial

**Repositorio:** Garciloga/codezero. **PR:** #293 DRAFT. **Entorno:** rama aislada; sin escrituras Supabase remotas, migraciones activadas, Stripe ni producción.

## Problema que resuelve

La prueba F4-03 del corte 16 pasó en PostgreSQL local, pero su función `stage_company_import` y las tablas empresariales eran **simulaciones mínimas**. El PASS del usuario (`20/20` y `EVOLUTION_F4_STAGE_BRIDGE: PASS`) no demostraba compatibilidad de F4-03 con el SQL empresarial que Garciloga realmente utiliza.

Se auditaron las migraciones existentes del repositorio:

- `supabase/migrations/20261008062034_company_teams_entitlements.sql` contiene las funciones **reales** `codezero_private.company_verified_email`, `public.company_seat_usage` y `public.company_can_invite`, junto con la definición de contratos/equipos.
- `supabase/migrations/20261021113000_deferred_company_import.sql` crea tablas y funciones **reales** `public.company_import_staging`, `public.company_import_rows` (campo `team_id`, no `team`), `public.stage_company_import`, `public.queue_company_import` y el control de entrega/reintentos.
- El puente Evolution sigue siendo `docs/garciloga-evolution/sql/import_stage_bridge_staging.sql` y no se ha instalado en ninguna base remota.

## Nuevo comprobador autónomo

`scripts/evolution-import-real-canonical-check.mjs`:

1. Rechaza URL remotas; solo acepta localhost y una base descartable con prefijo `evolution_import_disposable_`.
2. Crea una **segunda base local aislada** `evolution_import_disposable_canonical` en el mismo contenedor Docker temporal, y se niega a reutilizar una base ya existente.
3. Aplica `scripts/evolution-import-real-canonical-fixture.sql`, con prerequisitos **sintéticos** de Auth, empresas, contratos, equipo y auditoría. No copia datos de usuarios reales.
4. Lee y aplica sin modificar el cuerpo de las tres funciones de cupos/autorización/correo **reales** del archivo empresarial anterior.
5. Aplica sin modificaciones el archivo completo `20261021113000_deferred_company_import.sql` del repositorio; verifica que la tabla de filas utiliza el campo real `team_id`.
6. Aplica el DDL de aprobaciones F4 y el puente SQL en esta base aislada.
7. Comprueba las garantías de F4: el rol `authenticated` no puede ejecutar el RPC privado ni insertar filas directamente; manager y otra empresa reciben rechazo; una huella SHA256 manipulada es rechazada; staging real asigna `learner` y equipos exactos, solo una vez al repetir `actionId`.
8. Comprueba que el proceso no crea cuentas Auth, membresías ni invitaciones; que se puede revertir el staging pendiente y repetir la reversión sin duplicarla; que el historial conserva `prepare:1,approve:2,stage:3,rollback:4`.
9. Reduce el contrato de 5 a 4 cupos cuando ya hay tres miembros activos y verifica que un lote de dos personas sea rechazado íntegramente por capacidad, sin registros parcialmente preparados.
10. Emite el siguiente marcador **solo después de completar las comprobaciones**:

```text
EVOLUTION_F4_REAL_CANONICAL: PASS
```

La prueba anterior que utilizaba un mock sigue conservándose. `scripts/evolution-import-batch-docker.ps1` ahora ejecuta **ambas** y la nueva suite `tests/evolution-import-real-canonical-contract.test.mjs`.

## Qué ha sido efectivamente probado en este corte

- **6/6 contratos estructurales PASS** ejecutando sus aserciones sobre los archivos GitHub actuales en JS aislado.
- **Sintaxis del nuevo runner: PASS** en el parser V8.
- Las tres funciones reales se localizaron en el archivo de migración histórico y sus definiciones se pueden extraer.
- **PostgreSQL de la nueva suite: NOT RUN.** El entorno del asistente no tiene PostgreSQL/Docker local. No existe evidencia de que el nuevo comprobador termine en PASS hasta que el usuario lo ejecute.
- Las capturas anteriores de F4-02 y F4-03 siguen siendo válidas para las versiones que se probaron, pero **no sustituyen esta nueva certificación**.

## Límite de cobertura

Esta suite utiliza el **SQL canónico íntegro de la migración de importación**, no una imitación, pero crea de forma sintética sus tablas de dependencia (Auth/organizaciones/contratos/teams). No instala todas las 149 migraciones del repositorio, ni comprueba la configuración real de Supabase, RLS de todas las tablas, API Next/HTTP, trabajadores de correo o la administración de permisos desplegada en QA.

**F4-03 permanece PARCIAL** hasta superar esta integración en Docker y posteriormente el gate QA completo. No activa los tres flags de escritura ni invita usuarios.

## Comando PowerShell reproducible

Desde `codezero`, con Docker Desktop abierto:

```powershell
git fetch origin feat/garciloga-evolution-master
git switch feat/garciloga-evolution-master
git pull --ff-only origin feat/garciloga-evolution-master
powershell -ExecutionPolicy Bypass -File .\scripts\evolution-import-batch-docker.ps1
```

El lanzador elimina PostgreSQL temporal al finalizar. Progreso actual: **11/25 hitos (44%, +0 puntos completados)**, F4-03 parcial, 8 hitos parciales. PR DRAFT, sin producción ni costos adicionales autorizados.
