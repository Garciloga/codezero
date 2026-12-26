# QA / producción: conciliación de esquemas (30 octubre 2026)

**Ámbito:** garciloga-qa (lfbviwinvgcydgcpfezp) comparado con producción (kwfzhpapvpdatdfwhouf). Consultas de solo lectura a information_schema.tables.

## Hallazgo inicial

- Producción: 221 tablas públicas.
- QA: 215 tablas públicas.
- Diferencias iniciales: 35 tablas solo en producción y 29 solo en QA.
- Diferencia prioritaria **resuelta en QA:** practice_review_events y función record_practice_review ausentes en QA. Se replicó el contrato existente de producción, incluyendo columnas, restricciones, RLS, índices, GRANT y función.
- SQL de reconciliación exclusivo para QA: supabase/qa/20261030_practice_review_parity.sql.

## Evidencia

Migración aplicada en QA: qa_practice_review_parity_20261030 (PASS). Comprobación posterior:

- Tabla y RPC presentes, RLS activado.
- authenticated: SELECT propio permitido, INSERT directo denegado y función EXECUTE permitida.
- anon: SELECT y EXECUTE denegados.
- Transacción BEGIN/ROLLBACK con dos perfiles QA: propietario de dato, aislamiento de lectura, replay idempotente, payload reutilizado con cambios rechazado, eliminación directa denegada. PASS_QA_PRACTICE_REVIEW_TWO_USERS_RLS_IDEMPOTENCY_ROLLBACK.

Producción sin cambios. Las 29 tablas exclusivas de QA no se eliminaron ni se copiarán automáticamente.

## Siguiente fase

Conciliar el resto de diferencias por funcionalidad y origen de migración, nunca con CREATE TABLE indiscriminado. Priorizar soporte, comunidad, mentorías, finanzas y aprendizaje. Cada backfill QA requiere RLS, índices, referencias, privilegios y escenarios positivos/negativos de roles. Distinguir prototipos propios de QA.

Este contrato de base no equivale a una aceptación de navegador, Android o transacciones reales de clientes.
