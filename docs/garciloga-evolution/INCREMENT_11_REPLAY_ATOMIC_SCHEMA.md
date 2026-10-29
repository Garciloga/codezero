# Garciloga Evolution · Corte 11 — replay estable y esquema SQL atómico

**PR:** #293 DRAFT · **Rama:** feat/garciloga-evolution-master · **Estado:** desarrollo aislado, sin migraciones remotas ni alta de usuarios.

## Problemas localizados y corregidos

### 1. Reintentos con expiración distinta

El SQL de preparación cotejaba `v_row.expires_at` con el nuevo `p_expires_at`. Aunque el cliente mantuviera el mismo identificador, hash, número de filas y administrador, repetir una solicitud unos segundos después podía crear un conflicto **23505** simplemente porque el servidor había recalculado el vencimiento.

Ahora la comparación de identidad del lote se limita a **organización + batchId + actor + huella SHA-256 + número de filas**. Cuando el lote ya existe, la función devuelve la expiración **original inmutable**; una solicitud repetida no puede extender el plazo, alterar la revisión ni añadir un evento de auditoría.

Para evitar duplicados si se pierde la respuesta inicial, la API `POST /api/evolution/import-plan` obliga a entregar **batchId UUID estable** en la acción `prepare`. No genera un ID distinto en cada reintento. El cliente debe conservar el identificador para la intención concreta durante la revisión privada y volver a utilizarlo en reintentos. La API **rechaza el campo `expiresAt` enviado por el cliente**: solo calcula la propuesta de vencimiento con el reloj del servidor. Para un lote existente, devuelve el vencimiento recuperado del registro SQL, nunca la nueva propuesta de vencimiento.

La vista de CSV anterior solamente previsualiza; **no inicia aprobaciones** ni cambia cuentas. Estas reglas preparan el contrato para una futura UI de aprobación administrativa.

### 2. Exposición temporal de funciones privilegiadas

PostgreSQL concede por defecto EXECUTE a PUBLIC al crear funciones. El archivo SQL creaba funciones `SECURITY DEFINER` y luego revocaba permisos, lo cual habría podido generar un intervalo entre sentencias si se aplicaba sin transacción.

El esquema de staging completo, incluida la creación de funciones, **REVOKE de PUBLIC/anon y GRANT limitado a authenticated**, ahora está dentro de `BEGIN; ... COMMIT;`. Una falla aborta la transacción completa. Se mantienen `security definer set search_path=''`, `auth.uid()`, rol owner/admin vigente, tablas privadas con RLS y todas las verificaciones de multiempresa.

La propuesta SQL sigue en `docs/garciloga-evolution/sql/import_batch_staging.sql`, **no en supabase/migrations/**.

## Pruebas incorporadas

En `scripts/evolution-import-batch-parallel-postgres-check.mjs` se comprueba que repetir `prepare` con una **nueva fecha propuesta** conserva la original; la revisión sigue en 1 y la auditoría contiene únicamente `prepare:1` antes de aprobar. Se preservan las pruebas previas de CAS concurrente e idempotencia de aprobación.

Se añadieron dos suites a `tests/evolution-import-batch-contract.test.mjs`: límite transaccional de los permisos SQL, identidad estable de batchId en la API y retorno seguro de vencimiento. Abarcan todos los invariantes de seguridad de esta corrección.

**Evidencia real de esta entrega:**
- 10/10 callbacks de contrato PASS al ejecutar las mismas aserciones del archivo GitHub en un entorno JavaScript V8 aislado con implementaciones equivalentes de `assert.match`, `assert.equal`, `assert.ok`, etc.
- **No se ejecutó** `node --test` en un checkout de repositorio en esta sesión.
- **No se ejecutó** la nueva versión de SQL contra PostgreSQL: el runtime del asistente no posee PostgreSQL/Docker, y las dependencias de npm no estaban disponibles.
- El PASS de concurrencia de PostgreSQL 17 aportado en la captura anterior corresponde al **SQL de la versión anterior**. La corrección de transacción y expiración debe volver a probarse en PostgreSQL.

## Verificación reproducible en el PC ya utilizado

Con Docker Desktop funcionando y la rama del PR actualizada:

```powershell
git fetch origin feat/garciloga-evolution-master
git switch feat/garciloga-evolution-master
git pull --ff-only origin feat/garciloga-evolution-master
powershell -ExecutionPolicy Bypass -File .\scripts\evolution-import-batch-docker.ps1
```

El script inicia un PostgreSQL 17 **local descartable** y comprueba contrato, concurrencia, reintentos idénticos, intentos alterados y auditoría sin duplicados. Elimina el contenedor al finalizar.

**Criterio pendiente:** evidencia nueva de `REAL_POSTGRES_IMPORT_IDEMPOTENCY: PASS` y `REAL_POSTGRES_TWO_CONNECTION_CAS: PASS` con los cambios actuales, seguida de revisión de migración/privilegios contra el QA aislado antes de declarar F4-02 completado.

## Avance

**10/25 = 40% (incremento +0 puntos completos)**, F4-02 aún PARCIAL. No hubo merge, despliegue ni activación de bandera; F4-03 sigue pendiente y no existe ejecutor de altas de personal.

## Robustez del comprobador PowerShell/psql

El lector de recibos JSON en el comprobador PostgreSQL se actualizó para aceptar mensajes de estado `SET` previos a la respuesta JSON que puede imprimir `psql` al establecer rol y usuario. La ejecución de las aserciones de contrato del propio repositorio en V8 aislado alcanzó **10/10 PASS**; la sintaxis del runner se analizó sin errores y el parser de recibos pasó un ejemplo simulado con `SET`, `SET` y JSON. **Ninguna de estas comprobaciones sustituye PostgreSQL real.**
