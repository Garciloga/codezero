# Garciloga · Detroid/Prisma — conciliación de historial SQL en QA

**Estado:** conciliación de procedencia **PASS**, verificada mediante consulta `SELECT` contra `garciloga-qa` el 28/10/2026. **No equivale a una migración aplicada** ni es autorización para tocar producción.

## Evidencia congelada

Las tres migraciones **ya estaban aplicadas** a QA y permanecen registradas en `supabase_migrations.schema_migrations`. Cada archivo `*.history.sql` contiene el texto original de `array_to_string(statements,chr(10))`; ninguna copia es parte de `supabase/migrations/`.

| Versión | Nombre | MD5 del SQL original |
| --- | --- | --- |
| `20261026204828` | `detroid_personal_evidence_qa_20261026` | `f67db521e75bb75e93f0968e7f2c8496` |
| `20261026212756` | `detroid_feedback_reader_qa_20261026` | `792a517a9588919023bb491a3c44ab8b` |
| `20261026215000` | `detroid_attempt_index_qa_20261026` | `b1bdfb3a83add6e8756430b45e8d90b8` |

El manifiesto `manifest.json` contiene nombres exactos, tamaños y hashes; las copias GitHub fueron **comparadas íntegramente** (texto idéntico) contra QA en esta revisión.

## Resultado del preflight QA

Ejecutar **solo lectura** `supabase/qa/detroid_history_reconciliation_readonly.sql`. La respuesta observada fue:

```text
exact_count=true
hashes_match=true
original_function_matches=true
attempts_present=true
evidence_present=true
upgrade_not_yet_registered=true
qa_reconciled_for_incremental_draft=true
permitted_route=QA_EXISTING_INCREMENTAL_DRAFT_ONLY
```

El cuerpo de `public.detroid_attempt_store` coincide con MD5 `4f2611ad6bd3459f304ed001f7e0c3e3`. Las nuevas migraciones de **instalación inicial** `20261028045100` y `20261028045101` **no deben ejecutarse** contra esta QA preexistente.

## Dos rutas independientes y sin doble aplicación

**Base nueva y desechable:** después de instalar un baseline académico completo y compatible, usar solamente las dos migraciones de instalación inicial bajo `supabase/migrations/`. `supabase/config.toml` conserva `db.migrations.enabled=false`, por lo que NO se ejecutan automáticamente. No tratar las copias históricas como migraciones de instalación nueva.

**QA ya existente:** mantener las tres migraciones históricas con sus IDs reales; la **única actualización de código SQL prevista** es `supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql`. Exige esas tres identidades y MD5 exactos, huellas de columnas, RLS, privilegios, función original y postcondición. Se mantiene en `upgrade_drafts` y **no** en `supabase/migrations/` para evitar una cadena inválida.

**No ejecutar `supabase migration repair` para marcar como aplicadas las dos nuevas migraciones en QA.** Ello falsificaría el historial: sus SQL no se ejecutaron y la ruta incremental no es la ruta nueva. Tampoco habilitar `db push` hasta tener una estrategia separada para cada clase de base y el baseline completo.

## Puertas de salida para autorizar actualización de QA

1. Confirmar backup/restauración y repetir los preflights **inmediatamente** antes de aplicar, sin cambios de huellas, permisos ni datos.
2. Ejecutar `node scripts/detroid-dba-gate.mjs` en checkout actualizado con PGlite: se añadió test que rechaza un nombre de migración auténtico con contenido SQL falsificado.
3. Ejecutar `bash scripts/detroid-dba-disposable-postgres.sh` para pruebas adicionales de instalación nueva y CAS en PostgreSQL 17 aislado.
4. Revisar y autorizar explícitamente por DBA el DDL del draft incremental. Aplicar únicamente en el proyecto **QA verificado**, nunca en producción. La reversión manual —si es necesaria— está en `supabase/qa/rollback_drafts/`.
5. Verificar inmediatamente después la nueva MD5 de `pg_proc.prosrc` `d84a4900c9e0caa68b070a4221a46db1`, OID de función, grants, RLS, datos históricos y nueva entrada de migración **de upgrade** (no de fresh install).

**Estado al cierre de esta conciliación:** identidad y contenido de las tres migraciones QA **reconciliados mediante lecturas reales**; rutas separadas y verificables. El DDL incremental, la aprobación DBA y la nueva prueba regresiva posterior a esta conciliación siguen pendientes. PR #276 en DRAFT, sin fusionar ni desplegar.

## Actualización QA aplicada y verificada (28/10/2026)

Esta sección **reemplaza operativamente** el estado anterior de «pendiente de aplicar» del plan histórico anterior; se mantiene el texto previo como evidencia de las puertas de seguridad.

- Migración realmente aplicada **solo** a `garciloga-qa` mediante `apply_migration`: `20261028063750` / `detroid_existing_qa_request_id_guard_20261028`.
- Se utilizó exclusivamente el SQL incremental protegido. Las migraciones `fresh-install` `20261028045100` y `20261028045101` **no** se ejecutaron ni se marcaron como aplicadas en QA.
- El SQL aplicado se archivó sin cambios en `supabase/qa/applied_history/20261028063750_detroid_existing_qa_request_id_guard_20261028.sql`, MD5 `52c01299c7c54c1c77adf4585b28a7a4`.
- Estado de la función `detroid_attempt_store`: OID antes/después `26439`, nuevo cuerpo MD5 `d84a4900c9e0caa68b070a4221a46db1`. Las tres entradas históricas intactas.
- `supabase/qa/detroid_post_upgrade_verification_readonly.sql` se ejecutó con `qa_incremental_upgrade_verified=true`, permisos/RLS intactos y cero filas de prueba residual.
- Smoke QA: inserción y CAS válidos, rechazo `INVALID_REQUEST_ID` confirmado, borrado de fixture realizado; cero filas en intentos y evidencias al terminar.
- **No desplegado a producción**, no merge y no reparación ficticia del historial. El rollback sigue siendo manual, de uso exclusivo ante regresión verificada y tras revisión.

**Estado actual:** puerta de migración QA **PASS**. Para certificar producción deberán revalidarse la ruta de migraciones de producción, el baseline, autorización y QA funcional de toda la aplicación. PR #276 sigue DRAFT y el padre #262 sigue DRAFT.
