# CRM-03 · Notificaciones de prospectos

**Canal de captación existente:** formulario público Garciloga Talent (`app/components/talent-commercial/lead-form.tsx` → `POST /api/talent/commercial/leads`). No hay otros formularios públicos anónimos de solicitud comercial; `beta`, `addon-waitlist` y soporte exigen sesión.

## Flujo
1. Antispam y validación (sin cambios): token HMAC firmado de un solo formulario (≥2 s, ≤30 min), honeypot `website`, origen exacto, `Sec-Fetch-Site`, cuerpo ≤8 KB, campos duplicados rechazados, consentimiento versionado, límites global (100/h) y por correo con hash (3/h).
2. `crm_capture_lead` (RPC, solo `service_role`, actor owner/admin verificado):
   - Idempotencia: `dedupe_key = talent_commercial:HMAC(token)` + bloqueo transaccional. Una misma solicitud repetida (canal + correo + producto en 15 min) se agrupa (`repeat_count`).
   - Si el correo/teléfono ya tiene una oportunidad abierta, se actualiza ese expediente; si no, crea el prospecto (`crm_create_account`).
   - Registra la actividad `inbound` y un aviso en `user_inbox_notifications` por cada owner/admin activo (categoría `operations`, enlace `/admin/crm/solicitudes?id=…`).
3. Push: lo encola el trigger existente `user_inbox_mobile_push` para dispositivos con la categoría `operations`; el payload solo lleva categoría y enlace (sin datos personales). Lo envía el dispatcher `push.dispatch` si FCM/APNs están configurados.
4. Correo: si existen `CRM_LEAD_ALERT_TO`/`CRM_LEAD_ALERT_FROM` (o `GARCILOGA_OPS_ALERT_TO`/`_FROM`) y `NEXT_PUBLIC_APP_URL`, se encola en `notification_outbox` (dedupe por solicitud, supresiones respetadas) y lo envía `notify.dispatch` con Resend. `CRM_LEAD_EMAIL_ALERTS=0` lo apaga.

## Centro de notificaciones
- `/admin/crm/solicitudes`: Pendientes / Leídas / Todas, con nombre, empresa, medio de contacto, producto, fecha y origen; «Abrir expediente» marca leída y abre `/admin/crm?view=cuentas&account=…#detalle`.
- El estado leído es por persona y se sincroniza con `/notifications`.
- Tablas `crm_lead_intakes` y `crm_lead_intake_reads` sin permisos para `anon`/`authenticated`; solo el personal owner/admin las ve vía servidor.

## Pruebas
- `node --test tests/crm-lead-notifications.test.mjs tests/talent-commercial.test.mjs` (PGlite con el SQL real).
- `node scripts/talent-commercial-browser-check.mjs` (Chromium → Next → RPC → CRM + avisos, 4 idiomas).
- Migración: `supabase/migrations/20261107090000_crm_lead_notifications.sql` (aplicar primero en QA).
