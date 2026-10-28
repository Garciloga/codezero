# F12 · SQL promovido a migraciones

La implementación tiene una sola fuente en `supabase/migrations/`, con nombres generados mediante el CLI oficial 2.122.0:

1. Prerrequisito existente: `20261025150000_mobile_server_integrations.sql` (PR #220), sin cambios.
2. `20261025214327_android_engagement_account_state.sql`.
3. `20261025214405_android_engagement_study_reminders.sql`.

Los antiguos borradores se movieron; no hay copia duplicada del SQL. Las pruebas de cuenta y recordatorios usan las migraciones definitivas. La prueba de recordatorios instala también el prerrequisito real y verifica registro consentido, trigger de bandeja, claim/lease y confirmación del outbox, sin llamar a proveedores.

El destino de producción se identifica mediante el hostname público del cliente web y el catálogo del proveedor: codezero, ref kwfzhpapvpdatdfwhouf. QA compartida garciloga-qa no se consulta ni modifica con SQL. Preflight de producción consulta solo esquema, restricciones y calendario del runner; no datos de usuarios ni cabeceras/credenciales del scheduler. No usar db push masivo: estas tres migraciones son el único alcance Android previsto.

Mantener sin TTL o limpieza de historial. No se garantiza el envío real FCM ni la actualización del APK únicamente por haber aplicado las migraciones.
