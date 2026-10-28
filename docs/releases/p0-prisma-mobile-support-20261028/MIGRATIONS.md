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

## Migración aditiva de capítulos · 20261028100918

Archivo: supabase/migrations/20261028100918_detroid_chapter_rubrics.sql. Dependencias: esquema académico canónico, catálogo learning_activity_catalog, entrega/revisión académica, migración de intentos y source links académicos ya descritos arriba. No sustituye esas migraciones ni debe instalarse antes de ellas.

Instalación preparada: revisar SQL y backup en una base aislada, comprobar contratos existentes, aplicar con el pipeline de migraciones autorizado, verificar 23 bindings no aprobados y actividades inactive. El despliegue de código puede anteceder la aprobación: por defecto no consulta ni escribe estas actividades inactivas. Ningún SQL de esta entrega se ejecutó remotamente.

No contiene datos de clientes. Las claves son nuevas detroid-ch02..24-evidence-v2. Si una clave ya existe se conserva su catálogo; la escritura rechaza versiones/competencias discordantes. Una aprobación humana requiere revisar contenido/hash/competencias, modificar reviewStatus y manifiesto en código revisado y aprobar/activar el registro y actividad en una intervención DBA posterior autorizada. No se adjunta un script de autoaprobación.

La CLI Supabase disponible falló al crear la migración por intentar escribir /home/agent/.supabase, ruta de sólo lectura. Se preparó el archivo con timestamp UTC sin ejecutar migraciones. Los logs de ese intento se conservan como evidencia; no se atribuye un resultado remoto PASS.
