# Instalación aislada y reconciliación SQL

No se aplicó ninguna migración a Supabase remoto. supabase/config.toml mantiene db.migrations.enabled=false porque falta el esquema MVP original; no ejecutar db reset/db push sobre un proyecto enlazado para probar este lote.

## Fuentes canónicas

1. Migraciones existentes de perfiles, organizaciones/equipos, formación por puesto, learning_submissions/evidence, soporte y Storage privado.
2. 20261027220000_detroid_laboratory_rls.sql: promoción del único draft del laboratorio; conserva contratos y agrega snapshot de autorización service-only. Scripts de validación referencian esta fuente, no una copia.
3. 20261028045100_detroid_attempt_store.sql y 20261028045101_detroid_academic_evidence.sql: canónicas DBA del PR #276, conservadas. Instalación limpia rechaza esquemas preexistentes para impedir sobreescritura.
4. 20261028090238_p0_support_ticket_plan_snapshot.sql: sólo snapshot sobre support_tickets existente, extraído de #274; sin descuentos ni pagos.

QA que ya tiene tablas Detroid debe usar preflight/historia de supabase/qa y la ruta de upgrade previamente revisada, no reaplicar clean-install. Ver legacy_history/RECONCILIATION.md y upgrade_drafts. No se ejecutaron esas rutas remotamente.

## Procedimiento reproducible

En base nueva y desechable: restaurar esquema MVP/roles/auth/storage y aplicar dependencias existentes en orden; revisar colisiones con preflight readonly; aplicar las cuatro piezas según instalación limpia o upgrade. Verificar permisos de schema/table y EXECUTE, RLS y banderas antes de abrir funcionalidades en sandbox. No hay activación automática en producción.

Comprobaciones locales disponibles:

    npm ci --ignore-scripts --cache /tmp/garciloga-npm-cache
    node scripts/detroid-laboratory-db-check.mjs
    node --test tests/p0-support-snapshot.test.mjs
    node scripts/detroid-dba-gate.mjs

El CLI Supabase intentó generar el archivo de snapshot pero no puede crear su configuración en el home de sólo lectura de este entorno. Se preparó el archivo con timestamp UTC real y sin duplicar una migración existente; no fue un rechazo de aprobación del usuario.

Rollback: ROLLBACK.md. Aprobación/DBA e instalación remota pendientes; no declarar aislamiento formalmente certificado por los tests locales.
