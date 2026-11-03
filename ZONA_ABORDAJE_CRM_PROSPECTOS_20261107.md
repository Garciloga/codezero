# Zona de abordaje · Notificaciones de prospectos (CRM-03)

**Estado:** FUSIONADO en `main` · **NO desplegado** · espera la orden del propietario.
**PR:** #492 · **Migración:** `supabase/migrations/20261107090000_crm_lead_notifications.sql` · **APLICADA en producción** (`codezero`, ref `kwfzhpapvpdatdfwhouf`) el 2026-11-03.

> Fusionar no despliega: `vercel.json` tiene `git.deploymentEnabled: false`.

## Qué incluye
- Formulario público Talent → prospecto creado o actualizado en el CRM (idempotente, sin duplicados por reintentos).
- Aviso en la campana para cada owner/admin activo, con push automático si FCM/APNs están configurados.
- Centro `/admin/crm/solicitudes` (Pendientes/Leídas/Todas) con «Abrir expediente».
- Correo opcional: requiere `CRM_LEAD_ALERT_TO`/`CRM_LEAD_ALERT_FROM` (o `GARCILOGA_OPS_ALERT_*`) y `NEXT_PUBLIC_APP_URL`.

## Verificación de la migración (ejecutada)
`crm_lead_intakes` y `crm_lead_intake_reads` existen con RLS activo; `crm_capture_lead` y `crm_lead_mark_read` creadas; `anon` sin SELECT ni EXECUTE. Resultado: PASS.

## Compatibilidad
La migración es aditiva; el código actualmente desplegado sigue usando `crm_create_account` y no se ve afectado. El nuevo código requiere la migración (ya aplicada).

## Despliegue (solo con orden del propietario)
Despliegue manual de `main` a producción en Vercel.

## Prueba de humo después del despliegue
1. Envía el formulario de `/talent` con datos de prueba y consentimiento.
2. Como propietario, revisa la campana: «Nuevo prospecto: …».
3. Abre `/admin/crm/solicitudes`: debe aparecer como Pendiente con nombre, empresa, contacto, producto, fecha y origen.
4. «Abrir expediente» → ficha del CRM; la solicitud queda Leída.
5. Reenvía el mismo formulario: no debe crear otro prospecto (se suma un reintento).
6. Con una cuenta sin rol owner/admin, `/admin/crm/solicitudes` debe responder 404.

## Pruebas al fusionar
- `npx tsc --noEmit`: PASS.
- `node --test tests/crm-lead-notifications.test.mjs tests/talent-commercial.test.mjs`: 13/13 PASS.
- E2E navegador (`scripts/talent-commercial-browser-check.mjs`, backend PGlite): PASS.
- Envío real de correo/push: NOT RUN (sin credenciales en el entorno).

## Reversión
Revertir el merge de #492 y redesplegar. Las tablas pueden quedarse; no afectan a nada más.
