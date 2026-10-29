# Garciloga Evolution — Corte 8 — comprobación de dos conexiones (pendiente de motor)

**Rama:** feat/garciloga-evolution-master · **PR:** #293 DRAFT. Sin despliegues ni DB remota.

## Cambios implementados

Se detectó en el borrador SQL que prepare adquiría bloqueos en orden:
1. perfiles/membresía/organización FOR SHARE
2. lote FOR UPDATE

Mientras que decide hacía el inverso. Dos transacciones simultáneas podían quedar en deadlock. Se corrigió decide para seguir el mismo orden, reteniendo los bloqueos de autorización hasta terminar la transacción. El código repite la comprobación de permisos después de bloquear el lote.

Se creó scripts/evolution-import-batch-parallel-postgres-check.mjs para verificar con **PostgreSQL real**, tres conexiones independientes y una base nueva e identificada como **local y descartable**:
- Un backend retiene el lote con SELECT FOR UPDATE.
- Dos backends con owners/admins distintos envían approve(revision=1) sobre el mismo lote y actionId distintos.
- Se suelta el bloqueo; debe persistir **solo una aprobación** y el otro backend debe obtener SQLSTATE 40001 (revision conflict).
- Se comprueba estado approved/revision 2 y exactamente dos eventos de auditoría: prepare y approve.
- Se verifica rechazo para manager, consulta cross-tenant y DML directo por autenticados.
- No se crean personas, se envían invitaciones ni se conectan credenciales de Supabase.

La URL está validada estrictamente: solo localhost/127.0.0.1/[::1] y nombre de DB evolution_import_disposable_*, sin parámetros; se detiene ante un destino remoto. Requiere un servidor PostgreSQL realmente nuevo y vacío, con superusuario local y psql.

Se añadió en tests/evolution-import-batch-contract.test.mjs una regresión que obliga a ambos procedimientos a adquirir la membresía ANTES del lote y a revalidar la pertenencia en decide. Esta regresión **falla en el commit SQL original** (b3a476...) y **pasa en la rama corregida**.

## Ejecución

Este entorno no dispone de psql, postgres, initdb, Docker, Podman ni PGlite. El registro npm no puede resolver DNS y no existe paquete local en caché. Por tanto, **NO se ha podido ejecutar la prueba SQL real**.

Pruebas efectivamente realizadas:
- 12/12 verificaciones estáticas de orden, CAS, esquema, bloqueos de aprobación y rutas de prueba, PASS.
- Regresión de orden aplicada a SQL anterior y corregido: anterior FAIL esperado; corregido PASS.
- **Postgres con dos conexiones: NOT RUN**.
- PGlite: NOT RUN.
- CI, Next build, SQL RLS real: NOT RUN.

## Reproducir en un PC con PostgreSQL local

Crear una base nueva, vacía y DESCARTABLE llamada, por ejemplo, evolution_import_disposable_test (únicamente en un clúster de pruebas propio, no en una instancia de producción). La URL debe apuntar a localhost. En shell:

EVOLUTION_IMPORT_DISPOSABLE_DB_URL=postgresql://postgres@127.0.0.1:5432/evolution_import_disposable_test node scripts/evolution-import-batch-parallel-postgres-check.mjs

El script **crea roles y datos sintéticos en ese clúster local**: no debe apuntar a ningún clúster compartido, ni siquiera de QA. La base no se elimina automáticamente, para inspección manual. No se aplican migraciones remotas.

O, después de npm ci en el repo, ejecutar la prueba aislada en memoria:
node scripts/evolution-import-batch-disposable-db-check.mjs

PGlite valida SQL y CAS secuencial; NO sustituye la prueba de dos conexiones. Cuando se ejecuten ambos comprobadores con PASS y se revisen las políticas, podrá considerarse aprobar el hito F4-02. Hasta entonces, el SQL está SOLO en docs/garciloga-evolution/sql/, no en supabase/migrations, y GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL sigue OFF.

## Avance

Hitos completos 10/25 = 40%, +0. F4-02 aún PARCIAL; F4-03 PENDIENTE (escritor de usuarios deliberadamente no desarrollado). Ningún lote se ha persistido en una base real.
