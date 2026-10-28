# Detroid · DBA / migraciones / concurrencia — 27 octubre 2026

## Alcance y base
- Repo `Garciloga/codezero`; rama de trabajo `feat/detroid-dba-concurrency-migrations`, nacida de `detroid` SHA `616b58be362b22cdba9400e3757fc87427ab0dbe`.
- PR #262 continúa DRAFT; sin cambios a main, Stripe, producción, flags o APK.
- Los dos SQL de `supabase/local_qa_drafts/` se trasladan a migraciones versionadas `supabase/migrations/20261028045100_detroid_attempt_store.sql` y `supabase/migrations/20261028045101_detroid_academic_evidence.sql`. Las pruebas de PGlite ahora cargan las migraciones.
- Importante: `supabase/config.toml` tiene `db.migrations.enabled=false` porque el esquema MVP original no es íntegramente reproducible desde este repositorio. **No activar ni ejecutar db push/reset remoto automáticamente.** El historial de QA ya tiene migraciones Detroid individuales (20261026204828, 20261026212756, 20261026215000); antes de instalar estas migraciones, reconciliar explícitamente el historial y el esquema con DBA. Idempotencia estructural (IF NOT EXISTS/OR REPLACE) no sustituye esa reconciliación.

## Inspección DBA
- Tabla personal privada `codezero_private.detroid_attempts`: clave global por intento, llave de propietario, índice de listado por (owner_id, created_at DESC, id DESC); límite en comandos y revisión.
- RPC `public.detroid_attempt_store` SECURITY INVOKER, `search_path=''`, solo service_role, perfil activo y propiedad. Serializa compare-and-swap mediante `FOR UPDATE`, verifica revisión bajo bloqueo y rechaza reemplazo de historia y reuso de requestId.
- Refuerzo en esta migración: al anexar un comando, el último requestId debe ser texto no vacío (máx. 100 caracteres); antes, un requestId nulo evadía el cotejo de duplicados.
- Evidencias: tabla de enlace privado con `attempt_id UNIQUE` y `submission_id PK`; `submit_detroid_case_evidence` bloquea intento, serializa p_request mediante advisory transaction lock, requiere intento terminado y envía solo al flujo académico existente (sin otorgar competencias automáticamente).
- El API no debe aceptar `p_actor` del cliente: service_role puede representar cualquier actor. Derivarlo únicamente de sesión confiable. No exponer service_role ni código SQL privado al cliente.
- RLS sin policies en tablas privadas es intencional. En QA se confirmó mediante `has_function_privilege` y `has_table_privilege`: anon/authenticated **sin** EXECUTE sobre RPC ni SELECT sobre tabla; service_role **con** EXECUTE; RLS habilitado. Pendiente repetir en una base reinstalada desde migraciones, sin crear políticas permisivas.
- No se realizaron escrituras ni pruebas en producción.

## Prueba real ejecutada en Supabase QA
- Proyecto de pruebas `garciloga-qa`, PostgreSQL 17.11. Tabla y RPC Detroid previamente instaladas. No se aplicaron migraciones nuevas a la base remota en este trabajo.
- Insert de un intento sintético `dba_20261027_cas_a`: `applied=true`.
- Dos conexiones/consultas solicitadas concurrentemente sobre el mismo `id` y la misma revisión esperada 0. La primera retuvo la sentencia durante ~3 s después de efectuar CAS. Resultado **1 applied=true + 1 applied=false**; la revisión ganadora es 1. Esto comprueba el rechazo del perdedor, no throughput ni carga sostenida.
- La prueba compara el SQL existente en QA; el endurecimiento `INVALID_REQUEST_ID` de la migración todavía requiere re-ejecutar el test en PostgreSQL nuevo cuando el esquema se reinstale.
- Limpieza **PASS**: eliminado el intento sintético tras verificar la revisión y el comando ganador; consulta posterior a QA confirma **0 filas** residuales.

## Gates pendientes para firma DBA
1. Confirmar con DBA dependencias y datos existentes (perfiles, tablas académicas, versionado y registros de migraciones) antes de aplicar.
2. Ejecutar ambas migraciones desde cero en **Postgres desechable** basado en el esquema base real; repetir ejecución para validar que no produce drift; `supabase migration list`.
3. Ejecutar `node --test tests/detroid-attempt-store.test.mjs tests/detroid-attempt-list.test.mjs tests/detroid-academic-evidence.test.mjs` y la suite global, typecheck y build. Este turno no dispone de runner Node con dependencias.
4. Prueba con sesiones independientes para colisión de inserts, CAS de 10/50/100 escritores, renombre versus comando, submit evidencia simultánea y reintento de la misma solicitud, con bloqueo/latencia, verificación de cardinalidad y sin fugas entre propietarios.
5. RLS (anon/authenticated/service_role), ownership, aislamiento corporativo, revocación de perfil concurrente, `EXPLAIN ANALYZE` y advisors en DB de pruebas antes de aprobar.
6. Verificar CI y revisión del PR independiente. No fusionar hasta evidencia suficiente.

**Estado:** Migraciones versionadas preparadas, concurrencia CAS básica en PostgreSQL QA PASS, limpieza PASS, verificación de privilegios PASS; homologación DBA, concurrencia académica y despliegue siguen BLOQUEADOS.

## Ampliación de pruebas · 27 octubre, posterior al corte inicial
- PostgreSQL QA: **12 solicitudes de inserción** del mismo identificador sintético → una aplicada y once rechazadas; **12 solicitudes CAS** con revisión 0 → una aplicada y once rechazadas. Estado final revisión 1, 1 comando. Nota: llamadas concurrentes a través de un conector; la simultaneidad efectiva y los sockets independientes no se pueden demostrar con esos resultados.
- Limpieza verificada en una lectura posterior: **0 filas** con el ID sintético.
- Fortalecimiento SQL: `requestId` de nuevo comando debe coincidir con `^[a-zA-Z0-9_-]{1,100}$`, consistente con `lib/detroid/engine.ts`; se añadieron casos nulo, vacío, espacios, barra, longitud 101 y numérico.
- Dos casos PGlite preparados para competir con 12 llamadas académicas de igual UUID y 12 UUID distintos, exigiendo un único registro académico. PGlite usa una conexión virtual y **no constituye validación de concurrencia entre sesiones independientes**.
- Todas las nuevas pruebas de código y la migración modificada permanecen **NOT RUN** hasta contar con runner y una base desechable. No se desplegó el nuevo SQL en QA.

## Revisión de catálogo y plan de consultas — 27/10
- QA tiene índices `detroid_attempts_pkey`, `detroid_attempts_owner`, `detroid_attempts_owner_created` y en evidencia `submission_id PK`, `attempt_id UNIQUE`, `(owner_id,submitted_at)`. Restricciones de `revision`, `commands`, propietario y claves foráneas detectadas. No se observaron errores evidentes de definición en esos objetos.
- En `EXPLAIN (ANALYZE, BUFFERS)` del listado personal de QA, se observó uso de `detroid_attempts_owner_created` (Bitmap Index Scan) y duración de ejecución ~0.883 ms para **0 filas devueltas**. Es una verificación del plan, **no** una estimación de capacidad/rendimiento con carga real.
- QA tiene bloqueo `FOR UPDATE`, pero `current_sql_has_new_request_id_guard=false`: la mejora SQL recién versionada todavía no está instalada en QA. **No atribuir las pruebas de QA al SQL nuevo**.
- Se añadió `scripts/detroid-postgres-concurrency-check.mjs`: harness para Postgres real con 12 procesos `psql`/conexiones independientes; exige base vacía local llamada `detroid_test_*` y `DETROID_PG_TEST_DISPOSABLE=YES`, crea fixture y aplica solo la migración de intentos. Verifica inserción, CAS, historial y requestId inválido; al final elimina exclusivamente su fila sintética. **NOT RUN** porque no hay `psql` ni instancia Postgres desechable en esta sesión.
- Esta prueba adicional tampoco cubre evidencias académicas multi-sesión. Ejecutarla en un Postgres desechable con el baseline académico completo antes de aprobar el cambio.

### Ejecución controlada pendiente
```bash
# Solo en PostgreSQL local desechable con la base detroid_test_cas YA creada:
DETROID_PG_TEST_DSN='postgresql://postgres:***@127.0.0.1:54322/detroid_test_cas' \
DETROID_PG_TEST_DISPOSABLE=YES \
node scripts/detroid-postgres-concurrency-check.mjs
```
El DSN anterior es ilustrativo; sustituir credenciales localmente, nunca introducirlas en un commit ni en logs.

**Estado final de este corte:** CAS QA 12-way PASS, catálogo y plan de consulta inspeccionados, harness multi-conexión creado y nuevas regresiones PGlite preparadas. No se ejecutaron los nuevos tests o la migración actualizada. PR DRAFT, sin merge y sin cambios en producción.

## Corte adicional · protección de migraciones existentes (27/10)
- Detección de catálogo en Supabase QA: `detroid_attempts`, `detroid_academic_submissions`, `detroid_attempt_store` y `submit_detroid_case_evidence` **ya existen**.
- Nueva política **fail closed** para migraciones frescas: primera migración aborta con `DETROID_ATTEMPT_SCHEMA_PREEXISTS_RECONCILE_FIRST` cuando encuentra un almacén/RPC anterior. Segunda migración exige el almacén personal y aborta si la estructura académica/RPC ya existe. Ninguna migración puede silenciosamente reinterpretar la instalación QA previa como una instalación nueva.
- En el repositorio se añadieron tests PGlite para detectar que un segundo intento de instalar ambas migraciones se rechaza sin alterar el esquema. **Pruebas añadidas, NOT RUN** (falta instalación Node/PGlite en el runner disponible).
- Estas versiones SQL **no son un upgrade de QA**. Antes de aplicar a QA o producción, migrar el historial existente con una migración incremental DBA que preserve datos, no marcar arbitrariamente migraciones pendientes como aplicadas.
- Referencia oficial: https://supabase.com/docs/guides/deployment/database-migrations y https://supabase.com/docs/guides/local-development/cli-workflows

## Preflight DBA ejecutado contra Supabase QA — 27/10, corte de continuidad
Archivo versionado: `supabase/qa/detroid_dba_preflight_readonly.sql`. Es **solo lectura** (SELECT sobre catálogos/historial); se ejecutó realmente en el proyecto **garciloga-qa**, PostgreSQL 17.11.

| Verificación | Resultado |
| --- | --- |
| Tablas de intentos y evidencia | Ambas presentes |
| RPC de intentos / envío académico | Ambas presentes |
| Índice de paginación | Presente |
| Función de intentos SECURITY INVOKER | PASS |
| search_path restringido | PASS (Postgres lo guarda como `search_path=""`) |
| RLS de intentos | Habilitado |
| RPC service_role EXECUTE | Concedido |
| RPC anon/authenticated EXECUTE | Denegado |
| Tabla anon/authenticated SELECT | Denegado |
| Historial Detroid registrado en QA | 3 migraciones |
| Nueva migración fresca de Detroid debería bloquearse en QA | **Sí: RECONCILIACIÓN OBLIGATORIA** |

Las tres entradas detectadas corresponden a `detroid_personal_evidence_qa_20261026`, `detroid_feedback_reader_qa_20261026`, `detroid_attempt_index_qa_20261026`. La comprobación es una evaluación **del catálogo actual**; no instaló ni ejecutó la nueva migración en QA.

El runner de concurrencia independiente ahora se niega a utilizar **cualquier base local con relaciones de usuario ya presentes**, aunque su nombre coincida con `detroid_test_*`. La prueba contractual `tests/detroid-dba-preflight-contract.test.mjs` cubre que el preflight siga siendo SELECT y que el runner conserve el aislamiento. Dicha prueba Node sigue **NOT RUN**.

**Criterio de salida:** construir una migración incremental de upgrade compatible con las tres versiones QA existentes y validar el esquema base por un DBA, luego ejecutar PGlite + PostgreSQL multi-conexión; no automatizar `db push` con las migraciones frescas actuales.

## Migración incremental existente de QA — 28/10/2026, revisión preparada
**Archivos:**
- `supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql`: migra exclusivamente la validación `requestId` de `public.detroid_attempt_store` mediante `CREATE OR REPLACE FUNCTION`. No DML ni DDL de tablas; preserva OID, grants, índices y filas. No altera RPC académicas.
- `tests/fixtures/detroid_attempt_store_qa_before_upgrade.sql`: copia de esquema heredado del padre `detroid`; no desplegar.
- `tests/detroid-dba-existing-qa-upgrade.test.mjs`: comprueba preservación de intentos previos, OID/permisos, rechazo de IDs inválidos, re-ejecución denegada y rechazo ante historial incompleto o falta de tablas. **NOT RUN**, pendiente de dependencias PGlite.
**Comparación ejecutada en QA usando SELECT:**
- `pg_proc.prosrc` del RPC actual: md5 `4f2611ad6bd3459f304ed001f7e0c3e3`, 3459 bytes.
- Encontrado exactamente **1** punto de inserción, con **217 caracteres** de validación nueva.
- Hash previsto `pg_proc.prosrc` después del upgrade: `d84a4900c9e0caa68b070a4221a46db1`. Esto **no es resultado de ejecución de migración**; es una simulación pura con `replace` y `md5` en SELECT.
- Solo permite actualizar un cuerpo con el md5 auditado, las **tres migraciones Detroid ya registradas**, esquema académico e intentos existentes, y `SECURITY INVOKER` + `search_path` restringido.
- Aborta con errores `DETROID_QA_UPGRADE_*` ante cualquier drift de versión o historial. Nunca intenta crear nuevas tablas ni modificar datos de usuarios.
**Importante:** Las migraciones fresh-install `20261028045100` y `20261028045101` siguen bloqueando la base QA preexistente. El upgrade `20261028070000` es una **ruta DBA alternativa para QA existente** y no se puede aplicar mediante `db push` en cadena tal cual. Reconciliar el historial entre ambas rutas con DBA; no marcar versiones como aplicadas sin verificar el estado de cada esquema. No se ha aplicado ningún cambio DDL en Supabase QA.
**Por ejecutar:** `node --test tests/detroid-dba-existing-qa-upgrade.test.mjs tests/detroid-dba-migration-contract.test.mjs tests/detroid-dba-preflight-contract.test.mjs` en entorno con PGlite, más concurrencia real y CI. También revisar la transacción y lock de función sobre datos de prueba.

### Comprobación del fixture histórico y gate local
- **PASS (comparación de texto, solo lectura):** el cuerpo SQL de `public.detroid_attempt_store` del fixture del padre `detroid` es exactamente igual al `pg_proc.prosrc` de QA: **3459 caracteres, primer carácter diferente: ninguno**. Esto fundamenta el fingerprint del upgrade.
- Nuevo ejecutor único: `node scripts/detroid-dba-gate.mjs`. Ejecuta seis archivos de tests de Detroid (incluidos los nuevos PGlite, lectura de migraciones y contratos). Sin variables de entorno de Postgres, imprime explícitamente que el test multisesión no fue ejecutado.
- Opcional, solo cuando esté disponible una base vacía local: definir `DETROID_PG_TEST_DSN` y `DETROID_PG_TEST_DISPOSABLE=YES`, y el gate lanzará también 12 procesos `psql` independientes.
- Estado de ejecución: comparación fixture/QA PASS, preflight QA PASS, simulación SQL incremental sin DDL PASS; **pruebas PGlite, instalación SQL y psql multisesión NO EJECUTADAS** en este turno. No afirmar certificación completa.

## Endurecimiento y reversión controlada — continuación 27/10
- **Upgrade más restrictivo**: `20261028070000_detroid_attempt_store_existing_qa_upgrade.sql` exige las huellas exactas del inventario de columnas de `detroid_attempts` (`33ada2e574a26cc2127a807fc54928e7`) y `detroid_academic_submissions` (`6af45dc8a9b028dee5b7a8a630fc4327`), RLS en ambas, `UNIQUE(attempt_id)` académico y privilegios de RPC/tabla denegados a usuarios cliente. Se suma al control existente de MD5 del cuerpo, tres migraciones históricas, seguridad INVOKER, path restringido y postverificación del cuerpo.
- **PASS, QA, consultas SELECT:** ambas huellas correctas, RLS correcto en ambas, unicidad académica correcta; `anon` y `authenticated` no pueden ejecutar RPC ni leer intentos; `service_role` sí. La nueva versión de `supabase/qa/detroid_dba_preflight_readonly.sql` se ejecutó directamente y devolvió PASS en todos los campos `qa_upgrade_*_match`; `qa_upgrade_already_registered=false`.
- **Rollback manual DRAFT** (no se despliega automáticamente): `supabase/qa/rollback_drafts/detroid_attempt_store_qa_upgrade_rollback.DRAFT.sql`. Solo revierte el segmento de validación nueva cuando el cuerpo tiene MD5 `d84a4900c9e0caa68b070a4221a46db1`; exige como resultado exacto el original MD5 `4f2611ad6bd3459f304ed001f7e0c3e3`, conserva tablas e identidad de función.
- **PASS, simulación SQL SELECT en QA:** la sustitución hacia delante produce exactamente el hash esperado y el borrado del segmento de validación restituye exactamente el hash original; se verificó también la unicidad del segmento.
- **Pruebas PGlite añadidas (NOT RUN):** conservan un intento y registro académico precargados, ejecutan upgrade, verifican permisos/OID/datos y rechazos de entradas, ejecutan rollback y luego reaplican la actualización. También simulan columnas extras, RLS desactivado, índice de unicidad eliminado y grants públicos indebidos; deben abortar sin cambiar la función.
- **Contrato de archivo actualizado (NOT RUN):** comprueba igualdad literal entre el parche directo e inverso y que no haya DDL/DML de tablas.
- **Estado real:** código/versionado + preflight + simulaciones de huellas PASS. No se ejecutó migración, rollback ni tests PGlite. No hay aprobación de despliegue y se mantiene PR #276 DRAFT; no usar `db push` hasta conciliar las rutas de migración y su historial conforme a la documentación oficial de Supabase.

### Revisión estática de fuentes (no sustituye runtime)
- **SYNTAX PASS** al compilar sin ejecutar los cuerpos de 7 archivos JavaScript de prueba / harness, tras retirar únicamente declaraciones `import` para permitir parsing independiente de paquetes: `detroid-dba-existing-qa-upgrade.test.mjs`, `detroid-dba-migration-contract.test.mjs`, `detroid-dba-preflight-contract.test.mjs`, `detroid-attempt-store.test.mjs`, `detroid-academic-evidence.test.mjs`, `detroid-dba-gate.mjs` y `detroid-postgres-concurrency-check.mjs`.
- Esta comprobación confirma **sintaxis**, no prueba comportamientos de SQL, ejecución del runner ni semántica PGlite.
- QA: simulación SQL de transformación y rollback (SELECT solamente) `source_matches=true`, `upgrade_target_matches=true`, `rollback_restores_exact_original=true`, `rollback_guard_unique=true`. No DDL ni datos escritos.
- Runtime Node disponible en el entorno de trabajo, **pero faltan las dependencias del repositorio, incluido `@electric-sql/pglite`, el checkout y una base PostgreSQL local con `psql`**, y la red saliente para instalarlos. Test suite y smoke de Postgres: siguen NOT RUN.

## Separación de rutas de migración — corrección de secuencia
- La instalación *fresh* de Detroid permanece en `supabase/migrations/20261028045100_detroid_attempt_store.sql` y `supabase/migrations/20261028045101_detroid_academic_evidence.sql`.
- La actualización incremental destinada **solo a QA preexistente** fue aislada en `supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql` para impedir que el runner de migraciones de una instalación nueva ejecute un upgrade incompatible al final de la secuencia.
- No mover directamente este draft a `supabase/migrations/` ni ejecutarlo como `db push`. Requiere homologación del historial, DBA y ejecución manual controlada en un clon desechable de QA antes de tocar la DB remota.
- Prueba de contrato añadida para comprobar que el upgrade no entra en `migrations/` y que el draft sí conserva las protecciones de huella.

## Corrección del enrutamiento de migraciones y verificación contractual
- Se detectó incompatibilidad en la secuencia previa: la migración `20261028070000` solo acepta las tres migraciones históricas de QA, pero estaba colocada detrás de dos migraciones `fresh-install`, por lo que **fallaría en una base nueva**. Corregido en commit `bc87cd7`.
- `supabase/migrations/` ahora conserva solamente las dos migraciones Detroid de instalación inicial: `20261028045100` y `20261028045101`.
- El upgrade QA queda versionado en `supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql`. No forma parte de la cadena automática. Se actualizaron referencias de las pruebas y del informe.
- **PASS de verificación GitHub:** listado de `supabase/migrations/` en el head del PR contiene esas dos migraciones Detroid y no contiene el upgrade histórico.
- **PASS de 6 verificaciones contractuales** provenientes de las tres suites `detroid-dba-migration-contract.test.mjs`, `detroid-dba-preflight-contract.test.mjs` y `detroid-dba-upgrade-routing.test.mjs`, ejecutadas en un entorno JavaScript V8 con archivos recuperados de la rama mediante GitHub y adaptadores en memoria para operaciones `node:fs`/test/assert. *No equivalen a `node --test` con filesystem real ni a PGlite; se declara explícitamente la limitación.*
- El gate `scripts/detroid-dba-gate.mjs` ahora ejecuta primero las **tres suites sin dependencias** y acepta `--contracts-only`. En modo completo, exige la dependencia `@electric-sql/pglite` antes de las cuatro suites de base de datos. No consume GitHub Actions automáticamente.
- **Pendiente:** ejecutar el gate completo real en un checkout con `npm ci`, bases desechables y, en último término, PostgreSQL multisesión. No se instalaron paquetes ni se ejecutó DDL o DML en Supabase QA.

## Ejecución adicional del 28/10/2026 — evidencia y bloqueo real
- Se verificó desde el contenedor: `node v22.16.0` disponible, pero faltan `@electric-sql/pglite`, `psql`, `postgres/initdb` y no es posible resolver DNS de GitHub o npm. No se pudo clonar el repositorio o instalar dependencias de manera reproducible en este entorno. **Full test gate NOT RUN**. No ejecutar ni activar GitHub Actions de pago para suplir esto.
- QA Postgres, ejecución real de **12 RPC CAS** desde llamadas concurrentes del conector: **1 aplicada y 11 rechazadas**. Revisión final `1`, 1 comando; fila sintética `dba_20261028_stress_50` eliminada. Consulta posterior: cero filas del intento y cero evidencias asociadas. Esta comprobación valida la función **ya instalada en QA**; no el SQL de upgrade todavía no aplicado.
- Intentos de prueba de 50 y 30 herramientas concurrentes devolvieron límite de invocaciones antes de completar el registro de resultados; **NO se declaran esas corridas como PASS ni como 50/30 conexiones verificadas**. El intento sintético de la segunda corrida (`dba_20261028_stress_30`) se eliminó mediante filtro exacto de propietario/revisión. Comprobación posterior: cero intentos y cero evidencias de ambos identificadores.
- Pendientes: ejecución real del `node scripts/detroid-dba-gate.mjs`, instalación fresh en Postgres 17 desechable, upgrade/rollback sobre baseline QA clonado, concurrencia académica multi-conexión, aislamiento multiempresa, y CI. No se tocaron migraciones/remotos ni tablas de producción. PR #276 DRAFT.
- Conforme a la documentación oficial Supabase, `supabase migration list` compara historial local/remoto; `migration repair` edita solamente la tabla de seguimiento y no ejecuta SQL, por lo que **no usarlo para falsear una instalación de Detroid**. Primero reconstruir y comprobar baseline, luego elegir un único camino de migración.

## Ejecución en contenedor local aislado y pruebas reales Node (corte actual)
- Se creó `scripts/detroid-dba-disposable-postgres.sh`: infraestructura de certificación sin GitHub Actions. Exige `node_modules/@electric-sql/pglite`, Docker Engine y la imagen `postgres:17-alpine` previamente almacenada; **no descarga dependencias** ni publica puertos. El contenedor se ejecuta con `--network none` y únicamente `supabase/migrations/` montada **solo lectura** (sin exponer archivos `.env` ni código del resto de la aplicación). Se destruye al salir. Usa `docker exec psql` como adaptador para las 12 conexiones del harness y selecciona únicamente `detroid_test_cas`.
- Se añadió `tests/detroid-dba-disposable-runner-contract.test.mjs` al gate. **Node v22.16.0, ejecución real:** 2 tests, 2 PASS, 0 FAIL. Una comprobación de longitud y huella FNV1a confirmó que los archivos ejecutados localmente son **idénticos a los publicados en la rama**: shell 2116 caracteres / `b0223e3`, prueba 1027 caracteres / `7b9e051d`.
- **Bash syntax PASS** con `bash -n`. Prueba de fallo seguro **BLOCKED esperado, exit 2**: `BLOCKED: missing docker; no remote fallback or automatic installation`.
- La infraestructura **NO ha corrido PostgreSQL ni PGlite**, porque en este runtime no se cuenta con Docker, `psql`, el binario PostgreSQL o PGlite; ni existe acceso DNS al registro npm. Esta limitación no puede transformarse en un PASS de base de datos mediante análisis estático.
- Preflight real de QA PostgreSQL 17.11, **SELECT solamente**: 3 migraciones históricas exactas, hash RPC `4f2611ad6bd3459f304ed001f7e0c3e3`, upgrade remoto sin registrar, 0 intentos, 0 evidencias y 0 residuos de pruebas previas. Ningún DDL remoto ni despliegue.
- Comando de ejecución al contar con Docker, PGlite y caché local: `bash scripts/detroid-dba-disposable-postgres.sh`. Este comando ejecutará el gate completo y realizará limpieza automática del contenedor incluso ante error.

### Endurecimiento adicional del contenedor DBA
- Montaje Docker ajustado de la raíz del repositorio a **solo** `supabase/migrations/` en lectura. El contenedor no recibe archivos `.env` de Garciloga, datos de usuario ni recursos de otras áreas del proyecto.
- Suite `tests/detroid-dba-disposable-runner-contract.test.mjs` exige específicamente montaje SQL limitado y rechaza el montaje completo de la raíz.
- **Ejecución real Node v22.16.0, versión actual idéntica a GitHub:** 2 PASS, 0 FAIL; `bash -n` PASS. Huellas FNV1a: shell `e77ef7f2` (2204 caracteres), pruebas `33b8b889` (1175 caracteres).
- La instancia PostgreSQL en Docker **no fue arrancada** porque el runtime no tiene Docker ni PGlite. Sin cambios en QA ni producción.

## Incidencia Windows CRLF en PGlite — fallo real de usuario, corrección 28/10
- Fallo reproducible en PowerShell: `tests/detroid-dba-existing-qa-upgrade.test.mjs`, huella PGlite `c94e3f62e9f0b814f700ab64d826817d` versus huella esperada de QA `4f2611ad6bd3459f304ed001f7e0c3e3`. Varios tests de rechazo de drift también fallaban porque el mismo supuesto de huella base era incorrecto para Windows.
- **Causa confirmada con SELECT real en Supabase QA:** `md5(replace(prosrc,chr(10),chr(13)||chr(10)))='c94e3f62e9f0b814f700ab64d826817d'`. Es exactamente la huella observada por el usuario, producto de los finales de línea CRLF del checkout en Windows, no una transformación distinta de la lógica PL/pgSQL.
- **Corrección:** `tests/detroid-dba-existing-qa-upgrade.test.mjs` normaliza únicamente los tres archivos SQL de fixture, upgrade y rollback a LF en memoria antes de `db.exec`. Los *guards* estrictos de huella SHA/MD5 de las migraciones remotas siguen intactos.
- **Regresión:** `tests/detroid-dba-windows-line-endings.test.mjs` comprueba ambas huellas conocidas y verifica que la suite cargue las tres piezas mediante `loadSqlFixture`. Integrado al gate `--contracts-only`.
- **Segundo problema de Windows anticipado:** el harness multiconexión ya no necesita un script `psql` intermedio POSIX. En modo Docker utiliza `docker exec -i ... psql` desde Node y pasa el SQL como `/detroid-migrations/...sql`. En Git Bash se convierte el directorio host con `cygpath -m` y se evita MSYS path rewriting con `MSYS_NO_PATHCONV=1`. El montaje sigue restringido a `supabase/migrations`, solo lectura, `--network none`, sin puertos. El harness rechaza nombres de contenedor ajenos a `detroid-dba-test-<pid>`.
- **Validación de código realizada aquí:** se comprobaron los predicados de contrato de Docker mediante evaluador JavaScript y se verificó que el harness nuevo compila sintácticamente. **No afirmar PASS de PGlite ni de Docker PostgreSQL en este runtime**; se requiere reejecutar las pruebas reales en PowerShell desde la rama actualizada.
- **Comandos PowerShell para usuario:**
```powershell
cd "$HOME\OneDrive\Desktop\garciloga-qa-local\codezero"
git pull --ff-only
node .\scripts\detroid-dba-gate.mjs --contracts-only
& "$env:ProgramFiles\Git\bin\bash.exe" ./scripts/detroid-dba-disposable-postgres.sh
```
- Mantener PR #276 en DRAFT; sin merge, sin migraciones QA ni producción.

## Docker Desktop · fallo de nombre del contenedor (captura PowerShell 28/10)
- **Pruebas reales del usuario:** `node scripts/detroid-dba-gate.mjs --contracts-only` finalizó **10 PASS, 0 FAIL**. Las suites PGlite y PostgreSQL aún no están certificadas en esa ejecución.
- La invocación del runner terminó antes del arranque PostgreSQL: `Invalid container name (detroid-dba-test-$)`. Auditoría del archivo en GitHub mostró el bug literal `container="detroid-dba-test-$"`, sin expansión de ID.
- **Corrección en la rama:** `container="detroid-dba-test-${BASHPID}"`; Bash define `BASHPID` como identificador numérico de proceso, de modo que se respeta el patrón `detroid-dba-test-[0-9]+` que exige el validador de conexiones del runner.
- Se agregaron asserts de regresión para requerir el identificador de proceso y rechazar la versión terminada en `$`. Los **dos casos** de la suite de aislamiento fueron re-ejecutados en un evaluador JavaScript sobre el contenido actual de GitHub y dieron **2/2 PASS**. No equivalen a ejecutar Docker.
- **Siguiente prueba pendiente:** `git pull --ff-only` y lanzar el runner desde la carpeta `garciloga-qa-local/codezero` de PowerShell. Conservar PR DRAFT hasta pruebas de SQL/PGlite independientes.

## Evidencia confirmada por ejecución local Windows · 28/10/2026

**Fuente de evidencia:** captura de PowerShell compartida por el usuario tras ejecutar `bash ./scripts/detroid-dba-disposable-postgres.sh` desde `garciloga-qa-local/codezero`. Esta ejecución se hizo en la máquina del usuario, no en el entorno del asistente; el registro corresponde a la salida visible del terminal, no a una reejecución independiente por CI.

| Puerta | Salida visible | Estado |
| --- | --- | --- |
| PGlite / Node test runner | `tests 39`, `pass 39`, `fail 0`, `cancelled 0`, `skipped 0` | **PASS (captura local)** |
| Guardas de upgrade QA | Preserva intentos y permisos, rechaza historial incompleto, drift de columnas, RLS desactivado y grants inesperados | **PASS (tests incluidos)** |
| Reversión | Rechaza función no actualizada; prueba de upgrade/rollback y preservación de evidencia incluida en suite | **PASS (tests incluidos)** |
| PostgreSQL 17 local / `psql` procesos independientes | `PASS: independent psql processes; 1/12 insert, 1/12 CAS, single revision and command, invalid requestId rejected` | **PASS (captura local)** |
| Ejecutador total | `PASS: local disposable PostgreSQL and PGlite gates completed` | **PASS (captura local)** |
| CI en GitHub Actions | No se ejecutó; la evidencia proviene de ejecución local | **NOT RUN** |
| Migración sobre Supabase QA remoto | No se aplicó actualización ni se reparó historial | **NOT RUN / pendiente reconciliación** |
| Producción, Stripe, `main`, PR #262 | No se autorizó cambio alguno | **SIN CAMBIOS** |

Se observaron warnings Node `MODULE_TYPELESS_PACKAGE_JSON` en TypeScript; **no** detuvieron las pruebas y no equivalen a un error de runtime del módulo.

**Criterio de avance:** se levanta el bloqueo de ejecución de PGlite y PostgreSQL local independientes. Se mantiene pendiente el control DBA de compatibilidad de historial de migraciones ya existente en QA, el plan validado de upgrade remoto y el permiso expreso para aplicarlo; **no** afirmar que se certificó la aplicación de la migración en QA ni adelantar despliegue. PR #276 y PR principal #262 se conservan en DRAFT.

## Conciliación de las tres migraciones QA — 28/10/2026 (resuelta a nivel de historial)
- Se extrajeron los `statements` de las **tres migraciones Detroid ya registradas** en `supabase_migrations.schema_migrations` de `garciloga-qa`, sin modificar esa tabla ni el esquema. Se creó copia textual exacta bajo `supabase/qa/legacy_history/*.history.sql`, fuera de `supabase/migrations/`.
- Se cotejó **byte a byte** cada archivo recién guardado en GitHub contra su SQL remoto: 3/3 coincidieron íntegramente. `manifest.json` incluye versiones, nombres, MD5, cantidad de sentencias y octetos.
- El control `supabase/qa/detroid_history_reconciliation_readonly.sql` se **ejecutó realmente en QA**. Resultado: `exact_count=true`, `hashes_match=true`, `original_function_matches=true`, `attempts_present=true`, `evidence_present=true`, `upgrade_not_yet_registered=true`, `qa_reconciled_for_incremental_draft=true`. Ruta: `QA_EXISTING_INCREMENTAL_DRAFT_ONLY`.
- El borrador de upgrade en `supabase/qa/upgrade_drafts/` se endureció para rechazar **drift en el contenido SQL histórico**, aunque coincidan nombres y versiones. Comprueba `md5(array_to_string(statements,chr(10)))` contra las tres huellas originales y exige que no exista una cuarta migración Detroid. Se añadió test PGlite de nombres válidos con SQL manipulado y se cargan los tres snapshots reales en su fixture.
- Se añadió `tests/detroid-dba-history-reconciliation.test.mjs` al gate para verificar hashes de snapshots y carácter solo lectura del preflight. **Los tests recién introducidos aún no fueron reejecutados en el ordenador del usuario**; las 39 pruebas PGlite y el PostgreSQL independiente anteriores corresponden al commit anterior y siguen como evidencia histórica.
- **Decisión DBA:** procedencia e historia **reconciliadas con evidencia real**, pero no se ha aplicado la nueva actualización SQL en QA. `db push` / `migration repair` quedan explícitamente bloqueados para no marcar migraciones `fresh-install` como aplicadas falsamente. Procedimiento y puertas de autorización: `supabase/qa/legacy_history/RECONCILIATION.md`.
- **Pendiente para despliegue QA:** re-ejecutar el gate actualizado, repetir preflight inmediatamente antes, y aprobar/aplicar solo el upgrade incremental al QA correcto. PR #276 sigue DRAFT; PR #262, `main`, Stripe y producción no se modificaron.

## Reejecución tras conciliación exacta · evidencia PowerShell 28/10/2026

La captura de PowerShell aportada por el usuario muestra el **gate completo ejecutado localmente desde Windows**, tras incorporar las huellas de los tres scripts históricos, el test de manipulación de `statements` y la conciliación de QA.

| Prueba | Evidencia de la salida visible | Evaluación |
| --- | --- | --- |
| Pruebas automatizadas (Node/PGlite) | `tests 40`, `pass 40`, `fail 0`, `cancelled 0`, `skipped 0` | **PASS, captura del usuario** |
| Protección del historial | `QA incremental upgrade refuses forged historical statements even when names match` | **PASS** |
| Preservación de intentos y permisos | `QA incremental upgrade preserves real existing attempts, privileges and RPC identity` | **PASS** |
| Guardas de drift de columnas/RLS/grants | Casos `QA upgrade rejects ...` | **PASS** |
| PostgreSQL local con `psql` independientes | `PASS: independent psql processes; 1/12 insert, 1/12 CAS, single revision and command, invalid requestId rejected` | **PASS, captura del usuario** |
| Gate terminal del contenedor desechable | `PASS: local disposable PostgreSQL and PGlite gates completed` | **PASS, captura del usuario** |
| GitHub Actions CI | Sin evidencia de ejecución CI en esta captura | **NOT RUN** |
| Upgrade contra Supabase QA remoto | No forma parte del gate; migración aún no aplicada | **NOT RUN** |

Las advertencias `MODULE_TYPELESS_PACKAGE_JSON` no bloquearon las pruebas. Estos resultados se atribuyen a **la ejecución local del usuario**, no a una ejecución remota de CI ni a una migración aplicada en QA.

**Decisión:** se cierra la puerta de **pruebas locales + conciliación de historial**. Permanece abierta la puerta separada de **aplicación de DDL incremental en QA**, que necesita último preflight, autorización explícita y verificación posterior. Prohibido presentar este PASS como aprobación de producción o activar `db push`/reparación ficticia del historial.

## Supabase QA · actualización incremental aplicada — 28/10/2026

**Proyecto y alcance:** `garciloga-qa` (`lfbviwinvgcydgcpfezp`), PostgreSQL 17.11; **no producción**. Operación solicitada expresamente por el usuario. El PR #276 y el PR #262 permanecen DRAFT, sin fusión ni despliegue de la aplicación.

1. **Preflight en QA ejecutado:** `supabase/qa/detroid_history_reconciliation_readonly.sql` retornó `qa_reconciled_for_incremental_draft=true` y la ruta `QA_EXISTING_INCREMENTAL_DRAFT_ONLY`. `detroid_dba_preflight_readonly.sql` confirmó hashes de columnas, RLS, permisos y MD5 original `4f2611ad6bd3459f304ed001f7e0c3e3`. Antes: 3 migraciones Detroid, 0 intentos y 0 evidencias.
2. **DDL QA aplicado correctamente** con el conector oficial `apply_migration`, de manera transaccional, usando el SQL exacto de `supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql`. Nombre remoto `detroid_existing_qa_request_id_guard_20261028`; **versión registrada `20261028063750`**. Respuesta de aplicación `success=true`.
3. **SQL instalado auditado:** MD5 del texto de la migración `52c01299c7c54c1c77adf4585b28a7a4` (6215 bytes), igual bit a bit al SQL guardado en la rama GitHub. Copia del contenido realmente aplicado en `supabase/qa/applied_history/20261028063750_detroid_existing_qa_request_id_guard_20261028.sql` (fuera de `supabase/migrations/`).
4. **Postflight en QA ejecutado:** `supabase/qa/detroid_post_upgrade_verification_readonly.sql` retornó `qa_incremental_upgrade_verified=true`; 4 migraciones Detroid totales, 3 históricas intactas, 1 nueva exacta, MD5 nueva del cuerpo RPC `d84a4900c9e0caa68b070a4221a46db1`, mismo OID `26439`, `SECURITY INVOKER`, `search_path` restringido, RLS en ambas tablas, permisos de clientes denegados, `service_role` conservado.
5. **Smoke funcional QA realmente ejecutado:** mediante bloque `DO` en una única transacción se creó un intento sintético, se ejecutó un CAS válido, se confirmó que el siguiente CAS con `requestId='bad/identifier'` devuelve `INVALID_REQUEST_ID`, se preservó revisión 1/1 comando, y se eliminó el intento. Una consulta posterior comprobó `synthetic_attempts_remaining=0`, `synthetic_evidence_remaining=0`, totales 0/0.
6. **Advisors post-DDL:** no detectaron alertas críticas específicamente nuevas de Detroid; continúan avisos **INFO** `rls_enabled_no_policy` en dos tablas privadas, de acuerdo con la política deliberada server-only, y `unused_index` del índice académico en una base QA vacía. Referencia: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy.
7. **Reversión:** existe un borrador manual con huellas exactas `supabase/qa/rollback_drafts/detroid_attempt_store_qa_upgrade_rollback.DRAFT.sql`. No fue necesario ejecutarlo, no se aplicó `migration repair` y no se añadieron migraciones de instalación fresca como falsas entradas en QA.

**Resultado:** actualización incremental de **Supabase QA APROBADA**, incluyendo prueba funcional y limpieza, sin alterar datos académicos, Stripe ni producción. No se habilitó despliegue público. El PR #276 permanece DRAFT hasta revisión de integración / aprobación del coordinador del PR #262.

## Revisión de integración Prisma · compatibilidad del PR #276
- Auditoría transversal documentada en `docs/detroid/chat-workstreams/07-integracion-pr-276.md`.
- Se verificó la relación real de los siete frentes con la rama `detroid`: 03/04 ya están incluidos; 01/02/05/06 están divergidos y la rama 06 está **305 commits behind**. No fusionar de manera secuencial o a ciegas.
- El PR DBA #276 (29 archivos modificados) tiene **0 coincidencias exactas de rutas de archivos** con los cambios aún divergentes de 01/02/05/06. GitHub indica `mergeable=true` contra `detroid`, pero no valida contratos/runtime entre todos los frentes.
- Adaptadores de `detroid` y SQL de #276 verifican coincidencia de firmas RPC, perímetro `server-only`, `CODEZERO_DETROID` + sandbox, `organizationId:null`, `service_role` y revisión humana de evidencia.
- Diferencias detectadas en Frente 06 frente a fuentes: `scenarios/public-catalog.ts` difiere en `Object.freeze` y `saved-attempt-comparison.tsx` adapta tipos del integrador. Evitar sobreescrituras automáticas.
- Se añadió `tests/detroid-dba-crossfront-integration.test.mjs` al gate de fuente DBA. Sus 4 casos fueron evaluados sobre los archivos actuales obtenidos de GitHub por JavaScript en memoria y pasaron. `node --test` integral, `typecheck`, build y E2E multi-frente **NOT RUN** después de este cambio.
- **Estado:** compatibilidad estática DBA↔backend preliminar PASS; integración completa frente 06/P0 y release E2E pendientes. Sin merge, sin producción, sin cambio a Stripe ni aplicación adicional de SQL remoto.
