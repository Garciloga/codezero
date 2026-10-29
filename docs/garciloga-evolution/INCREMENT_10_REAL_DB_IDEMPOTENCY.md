# Garciloga Evolution — Corte 10 · idempotencia en PostgreSQL real

PR #293, rama `feat/garciloga-evolution-master`. Las escrituras de personal siguen deshabilitadas.

## Cambio de código

Se amplió `scripts/evolution-import-batch-parallel-postgres-check.mjs`, el mismo programa cuya carrera CAS de dos conexiones obtuvo PASS en el PostgreSQL 17 descartable del usuario. Ahora, **después de la prueba de aprobación competitiva**:

1. Se reenvía exactamente la misma aprobación ganadora (mismo admin, actionId, revisión y fingerprint). Debe devolver estado `approved`, revisión 2, sin un evento nuevo.
2. Se reutiliza ese actionId con decisión `reject`, otro actor autorizado, otra revisión o fingerprint distinto. Cada caso debe devolver SQLSTATE **23505** (conflicto, no idempotencia).
3. Se reenvía la preparación del mismo lote con los parámetros exactos. Debe conservar revisión 1, sin duplicado. Con fingerprint distinto u otro administrador debe devolver **23505**.
4. Se prepara un segundo lote de prueba y **dos conexiones PostgreSQL envían al mismo tiempo la misma aprobación**, con exactamente el mismo actionId y actor. Ambas deben terminar con éxito en revisión 2, creando solo **un** evento de aprobación.
5. Se vuelve a inspeccionar la auditoría de ambos lotes; cada uno debe tener únicamente dos eventos, `prepare` y `approve`.
6. Se conservan los controles de manager denegado, lectura cross-tenant y DML autenticado prohibido, y los mensajes PASS se imprimen **después** de comprobarlos.

Un resultado completo debe incluir:

```text
REAL_POSTGRES_IMPORT_IDEMPOTENCY: PASS (exact retries unchanged, mismatched action IDs 23505, concurrent identical approvals 1 event)
REAL_POSTGRES_TWO_CONNECTION_CAS: PASS (1 approved, 1 SQLSTATE 40001, 2 audited events)
```

El primer PASS será **nuevo**. El segundo ya fue validado en la captura anterior del usuario, pero debe volver a superarse en esta versión de código.

## Ejecución segura para Windows

Se creó `scripts/evolution-import-batch-docker.ps1` (PowerShell) para un solo comando desde un checkout actualizado del PR #293:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\evolution-import-batch-docker.ps1
```

Requiere Docker Desktop y acceso a descargar/usar las imágenes `postgres:17` y `node:22-bookworm`. Crea un contenedor aleatorio con base `evolution_import_disposable_test`, inicia PostgreSQL 17, instala `psql` solo en un contenedor Node descartable, ejecuta `node --test tests/evolution-import-batch-contract.test.mjs` y después el comprobador real, finalmente borra PostgreSQL temporal incluso en error.

**No acepta ni construye URL de bases Supabase remotas.** No instala migraciones en QA/producción ni invita usuarios.

## Evidencia y límites del corte

- Lectura de fuente GitHub tras corrección del test de autorización: **15/15 comprobaciones estáticas PASS**. El contrato SQL revalida el rol cuatro veces (prepare, dos veces decide y read), y el test se actualizó para reflejarlo.
- El programa ampliado pasó una comprobación sintáctica V8 después de adaptar las declaraciones de importación para inspección. **No** es ejecución del programa en PostgreSQL.
- Se añadió regresión de contrato en `tests/evolution-import-batch-contract.test.mjs` para la nueva cobertura; suite de test de Node **NO EJECUTADA** todavía en checkout íntegro.
- Se intentó obtener PostgreSQL desde `apt-get` en el entorno del asistente: falla DNS `deb.debian.org`; no hay binarios `psql`, `postgres`, Docker ni PGlite. **El nuevo gate SQL de idempotencia NO HA SIDO EJECUTADO**.
- Evidencia previa del usuario para carrera competitiva: CAS de dos conexiones PASS con SQLSTATE 40001 y auditoría de 2 eventos, registrada en `INCREMENT_09_LOCAL_POSTGRES_CAS_EVIDENCE.md`.

## Criterios de progreso

- F4-02 permanece **PARCIAL** hasta el PASS del nuevo gate de reintentos sobre PostgreSQL y revisión de los contratos de migración/privilegios.
- F4-03 permanece pendiente, deliberadamente sin escritor de empleados.
- Progreso maestro **10/25 = 40%, +0 puntos completos**, ocho hitos parciales.
- PR #293 sigue DRAFT, sin merge/despliegues; la aprobación durable requiere un segundo feature flag por defecto OFF.
