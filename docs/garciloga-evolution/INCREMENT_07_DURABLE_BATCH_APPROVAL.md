# Garciloga Evolution · Corte 7 — intención durable, CAS y auditoría de importación

PR #293 · rama feat/garciloga-evolution-master. Implementación aislada, no desplegada.

## Entregado en código

- Borrador DDL: docs/garciloga-evolution/sql/import_batch_staging.sql.
- Reversión exclusiva de laboratorio: docs/garciloga-evolution/sql/import_batch_rollback_staging.sql.
- API de intención y decisión: app/api/evolution/import-plan/route.ts, separado de la API existente de previsualización.
- Comprobador de PostgreSQL descartable: scripts/evolution-import-batch-disposable-db-check.mjs.
- Pruebas de contrato: tests/evolution-import-batch-contract.test.mjs.

Los registros persistidos son solo organización UUID, batch UUID, solicitante, fecha de caducidad, número de filas, huella SHA-256, estado y revisión. No se guarda correo, CSV, nombre ni datos de empleados. Tabla de auditoría append-only con action_id único, revision y actor_id.

Tres funciones SQL preparadas:
1. public.evolution_import_batch_prepare: requiere sesión y owner/admin activos de la misma organización; valida huella, tamaño y caducidad; registra prepare y reintentos idénticos.
2. public.evolution_import_batch_decide: bloquea el lote FOR UPDATE, revalida la membresía, verifica revision/fingerprint/actionId, persiste approve/reject/void y un único evento de auditoría en la misma transacción. Las decisiones diferentes bajo una revision antigua deben producir CONFLICT; reintentos idénticos retornan el estado guardado.
3. public.evolution_import_batch_read: solo muestra metadatos del lote al owner/admin vigente de esa empresa.

Seguridad: tablas en codezero_private con RLS habilitado, sin grants directos a anon/authenticated; RPCs con SECURITY DEFINER, search_path vacío, objetos totalmente calificados, auth.uid() y autorización viva bajo bloqueo. REVOKE EXECUTE desde PUBLIC y anon, GRANT solo authenticated. No service_role browser ni identidad/rol proporcionados por el cliente.

Dos puertas de activación:
- evolutionFeatureEnabled('F4') requiere el sandbox identificado.
- GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL=1 es una segunda autorización de entorno, inicialmente AUSENTE/OFF. La API retorna 404 mientras no estén ambas activas.

El estado approved es una **aprobación de intención**, no de importación ejecutada. El estado voided anula esa intención y no revierte altas porque NO se han efectuado altas. No hay writer de usuarios, invitaciones, upsert ni modificación de permisos.

## Pruebas y limitaciones

- Inspección de GitHub: 18/18 comprobaciones estructurales de SQL, API y comprobador de laboratorio PASS. Posteriormente se añadió el guard independiente de aprobación durable.
- SQL y API se guardaron en el PR; no se aplicó una migración en Supabase remoto.
- **PostgreSQL descartable NO EJECUTADO en esta sesión:** el runtime local no tiene psql, postgres ni @electric-sql/pglite instalado, y npm no pudo resolver registry.npmjs.org (EAI_AGAIN). No es correcto reportar PASS de CAS real, roles, permisos o serialización.
- El script PGlite cubre SQL de creación, prepare/idempotencia, permisos owner/admin, cross-tenant, CAS obsoleto secuencial, approve/void y auditoría inmutable. **PGlite usa una conexión interna, no demuestra carreras simultáneas entre dos backends independientes**.
- Antes de aceptar F4-02 como completado hay que ejecutar pruebas en PostgreSQL real de dos conexiones simultáneas, comprobar los SQLSTATE y revisiones, y comparar migraciones existentes.
- TypeScript/Next build y suite completa del repositorio: NOT RUN.
- No se ejecutaron GitHub Actions de pago.

## Cómo reproducir en un checkout local, sin tocar ninguna cuenta

1. npm ci (el paquete @electric-sql/pglite ya está declarado en devDependencies).
2. node scripts/evolution-import-batch-disposable-db-check.mjs
3. node --test tests/evolution-import-batch-contract.test.mjs
4. npm run typecheck

No conectar un DATABASE_URL remoto ni ejecutar supabase db push. Este comprobador crea una instancia PGlite en memoria y la cierra, sin llamar Supabase. La propuesta SQL está en docs/, no en supabase/migrations/. Solo tras pruebas locales y revisión de seguridad se deberá generar el archivo de migración mediante la CLI del proyecto, verificar diffs y aprobar su aplicación a QA. Aún no corresponde habilitar en producción.

## Hitos

- F4-02 PARCIAL: SQL de aprobación durable, CAS y auditoría codificado, no probado contra motor.
- F4-03 PENDIENTE: escritor de empleados/contratos con RLS y control de cupos, explícitamente NO implementado.
- F4-04 PARCIAL: API de intentos aprobaciones construida, faltan DB/test real.
- F4-05 PARCIAL: auditoría + void de intención, faltan QA y reversión operativa de registros si algún día existe escritor.
- Porcentaje total sigue 40% (10/25 hitos completos, +0 puntos de hito), hasta superar el gate de pruebas.

No fusionar #293 ni desplegar por este corte.
