# Garciloga 360° · Arquitectura del ecosistema de aprendizaje

Una sola capa común en lugar de diez sistemas:

- **Datos**: `supabase/migrations/20261026090000_learning_ecosystem_360.sql`. Tabla `eco_items` (todos los contenidos, discriminados por `module_key` + `kind`), `eco_item_versions`, `eco_assignments`, `eco_progress` (+ `eco_sync_ops`), y tablas de módulo: `eco_pulse_*`, `eco_session_seats`, `eco_portal_members`, `eco_launch_*`, `eco_guild_members`, `eco_posts`, `eco_post_reports`, `eco_offline_grants`, `eco_module_settings`.
- **Autorización**: RLS en todas las tablas; `authenticated` solo lee. Escrituras únicamente por funciones `public.eco_*` ejecutables por `service_role`, que re-verifican actor, rol, `member_kind`, plan (`organization_contracts.plan_name`) y flag del módulo. Visibilidad única: `codezero_private.eco_can_view` (security definer, usada por RLS y funciones).
- **Reutiliza**: organizaciones, membresías, equipos, `can_edit_academy`, `organization_audit_log`, `notify_in_app` (categorías existentes `assignment`, `review`, `workshop`, `message`).
- **Contrato puro**: `lib/eco/ecosystem.ts` (registro de módulos, validación, rúbricas, SM-2 de cola, ICS, cola offline) y `lib/eco/starter-content.ts`.
- **Servidor**: `lib/eco/server.ts` (`ecoContext`). API: `POST /api/teams/eco` (acciones), `GET /api/teams/eco/ics`, `GET|POST /api/teams/eco/sync` (web y móvil).
- **UI**: `/teams/[org]/eco` (hub), `/eco/settings`, `/eco/[module]`, `/eco/[module]/[itemId]`; enlace "Academia 360°" en la navegación. Estilos `app/eco-360.css`.
- **Flag global**: `GARCILOGA_ECOSYSTEM=1` (apagado por defecto) + flag por organización y módulo + plan mínimo.
