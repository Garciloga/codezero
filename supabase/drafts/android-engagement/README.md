# F12 · borradores SQL sin aplicar

No son migraciones automáticas. Orden local de revisión: `account_state.sql`, después `study_reminders.sql`, sobre la base existente que incluye perfiles, membresías, dispositivos móviles, bandeja y outbox push.

Se ejercitan con `node --test tests/mobile-study-db.test.mjs tests/mobile-study-reminders-db.test.mjs` usando PostgreSQL PGlite desechable. No usan credenciales remotas ni escriben QA compartida. Los fixtures prueban RLS, permisos RPC, UUID/replay, revisiones, conservación, horarios y deduplicación; no certifican la instalación sobre una copia íntegra del esquema productivo ni entrega real de FCM.

Antes de activar: revisar esquema íntegro en entorno dedicado autorizado, transformar en migraciones con orden/dependencias, aplicar allí y verificar dos cuentas, organizaciones, dos dispositivos y despachador existente. Mantener flags apagados hasta completar esos controles. No programar TTL o limpieza de historial.
