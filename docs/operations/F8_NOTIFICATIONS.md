# F8 · Notificaciones y comunicaciones

Estado: **código listo para desplegar apagado**. Las pruebas E2E/QA quedan para el final (las corre el propietario).

## Qué incluye

**Avisos in-app (ya en producción, corregido aquí)**
- `lib/notifications-server.ts`: el feed ordenaba fechas como texto mezclando UTC, `-06:00` y milisegundos; al recortar a 150 podía descartar avisos recientes. Ahora compara instantes (`noticeInstant`).

**Correos automáticos (nuevo, opt-in)**
- Preferencias por usuario en `/profile` (`app/components/notification-email-preferences.tsx`), apagadas por defecto, ES/EN/PT/FR, 8 categorías.
- Cola `notification_email_outbox` con deduplicación `(user_id,event_key)`, `FOR UPDATE SKIP LOCKED`, 5 intentos, backoff exponencial, recuperación de locks de 15 min, límite de 10 correos/usuario/día.
- Productores (solo después de una mutación autorizada y exitosa): respuesta de soporte por admin, asignaciones/refuerzos, revisiones de entregas, cambios de mentoría y mensajes de compañía (audiencia activa ≤ 50, sin el remitente).
- Los correos nunca incluyen títulos libres, cuerpos de mensajes, calificaciones ni HTML: solo una plantilla fija y enlaces a `/notifications` y `/profile`.
- Worker `app/api/internal/notification-email/route.ts`:
  - `POST` con cabecera `x-garciloga-job-secret` = `CODEZERO_NOTIFICATION_JOB_SECRET` (≥ 32 caracteres).
  - `GET` para Vercel Cron con `Authorization: Bearer $CRON_SECRET` (≥ 32 caracteres).
- Registro, verificación y recuperación de contraseña siguen en Supabase Auth; no pasan por esta cola.

## Activación por entorno

Sin variables, todo responde 404 y no se encola nada. Es seguro desplegar el código.

| Entorno | Variables requeridas |
|---|---|
| QA alojado (`garciloga-qa`) | `CODEZERO_NOTIFICATION_EMAIL=1`, `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_SANDBOX_PROJECT_REF=lfbviwinvgcydgcpfezp`, `CODEZERO_NOTIFICATION_ALLOWED_EMAILS` (≤ 10 buzones QA) |
| Local | `CODEZERO_NOTIFICATION_EMAIL=1`, `CODEZERO_ENVIRONMENT=sandbox`, Supabase en `localhost`, allowlist |
| Producción | `CODEZERO_NOTIFICATION_EMAIL_PRODUCTION=1`, `CODEZERO_ENVIRONMENT=production`, `VERCEL_ENV=production` y Supabase de producción. Sin allowlist: cualquier usuario activo, verificado y con opt-in |

Envío (común):
- `CODEZERO_NOTIFICATION_SEND_MODE` ausente o `dry_run` → se marcan `simulated`, **no sale ningún correo**.
- Envío real con Resend: `CODEZERO_NOTIFICATION_SEND_MODE=resend` + `CODEZERO_NOTIFICATION_SENDING_APPROVED=1` + `RESEND_API_KEY` + `CODEZERO_NOTIFICATION_FROM` (dominio verificado) + `NEXT_PUBLIC_APP_URL` con origen `https://`.
- 2xx del proveedor = *aceptado*, no entregado.

## Pasos de despliegue

1. Aplicar `supabase/migrations/20261021090000_notification_email_outbox.sql` en **garciloga-qa** (aditiva e idempotente; no envía nada).
2. Desplegar la rama en Preview con las variables de QA y `dry_run`. Programar el worker (Vercel Cron o un scheduler externo con el POST).
3. Probar en QA (ver checklist), luego cambiar a `resend` solo con buzones QA de la allowlist.
4. Con aprobación del propietario: aplicar la misma migración en producción, desplegar con las variables de producción en `dry_run` y, después, activar `resend`.

Nota: en el plan Hobby de Vercel el cron solo corre una vez al día. Para avisos más frecuentes usa Pro o un scheduler externo que llame al `POST`.

## Checklist de QA (para el final)

- `npm test`, `npm run typecheck`, `npm run build` sobre la SHA exacta.
- RLS: un usuario solo lee sus preferencias; la cola no es visible para `authenticated`.
- Dedupe, 5 fallos → `dead`, expiración de lock, concurrencia de dos workers.
- Opt-out entre encolar y enviar → `suppressed`; cuenta sin verificar → `suppressed`; fuera de la allowlist en QA → `suppressed`.
- Cada productor encola exactamente un evento tras su mutación; un error de la cola no revierte la mutación.
- Secretos: POST/GET sin secreto o con secreto corto → 401.
- 4 idiomas × 8 categorías; ninguna URL o contenido libre en el correo.
- Feed in-app: avisos con `-06:00` y UTC aparecen en orden cronológico real.

## Pendiente fuera del código

- SPF, DKIM y DMARC del dominio remitente en Resend.
- Webhook de rebotes/quejas y baja por enlace firmado (hoy la baja se hace desde `/profile`).
- Revisión legal de consentimiento y retención (limpieza sugerida a 30 días, comentada en la migración).
