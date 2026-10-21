# Lote 2 · Integraciones y avisos · 22 de octubre de 2026

El Lote 2 crea una infraestructura común para ejecutar procesos y enviar avisos sin duplicarlos. Se construye sobre el Lote 1 y el programador de Supabase que ya funcionaba (Bloque A).

## Entregado

- **Cola de trabajos (F7):** tabla `ops_jobs` con clave única para cada trabajo, de modo que repetirlo no duplica el trabajo. Incluye prioridad, reserva con vencimiento, historial de intentos (`ops_job_attempts`) y espera creciente entre reintentos (1, 4, 16, 64 min…, con tope de 6 h). Al agotar sus intentos, o ante un error permanente, el trabajo pasa a la **cola de fallidos**, desde donde se puede reintentar o descartar manualmente, con auditoría y permisos de Owner o Ingeniería.
- **Ejecución programada:** `ops_schedules` encola cada trabajo una sola vez por turno. `notify.dispatch` corre cada 5 minutos y `finance.daily` todos los días a las 13:40 UTC. El programador de Supabase llama a `/api/cron/ops` cada 5 minutos con la credencial de Vault existente; el cron diario de Vercel queda como respaldo. Un trabajo que termina en la cola de fallidos envía un aviso por correo, una sola vez por trabajo.
- **Conectores:** Resend, Stripe, SAT, el programador y el PAC. Las credenciales siguen en Vercel o Vault; el panel solo indica si están configuradas y nunca muestra su valor. Cada proveedor tiene un límite de solicitudes por minuto (Resend 20, Stripe 30, SAT 20).
- **Avisos (F8):**
  - Correo: bandeja `notification_outbox` con clave única y tipo de plantilla. Antes de crear un correo se revisan las preferencias del usuario y las direcciones suprimidas. Cada envío usa `Idempotency-Key` por mensaje. Los errores 4xx son permanentes; los 5xx, 408 y 429 se reintentan.
  - En la app: tabla `user_inbox_notifications`, que cada usuario lee solo con sus propios permisos (RLS). Se integra al centro de avisos con el nuevo tipo «Avisos operativos», traducido a inglés, portugués y francés.
- **Seguimiento de entregas:** webhook `/api/webhooks/resend` con firma Svix verificada (HMAC-SHA256, ventana de 5 min y secretos rotados). Registra entregado, retrasado, rebote y queja sin procesar dos veces el mismo evento, y sin retroceder de estado. Un rebote o una queja suprime la dirección para futuros envíos; quitar una supresión requiere confirmación, queda auditado y no borra la fila: se marca como levantada con fecha y responsable.
- **Avisos migrados:** las alertas de Finanzas ahora pasan por la bandeja común con seguimiento de entrega. Además, el owner y el personal de Finanzas reciben un aviso diario en la app mientras haya alertas abiertas. Las invitaciones de empresa siguen con su ruta propia: sin dominio verificado, Resend solo puede entregar al correo dueño de la cuenta. Se migrarán cuando exista el dominio.
- **Panel:** `/internal/operations`, enlazado desde la tarjeta «Tecnología» del centro interno. Muestra intentos y fallos de los últimos 7 días, duración p95, conectores, programación con «Ejecutar ahora», cola de fallidos, trabajos recientes, correos con su estado de entrega (direcciones enmascaradas) y supresiones.

## Configuración en producción

`RESEND_API_KEY` es una clave solo de envío. `RESEND_WEBHOOK_SECRET` corresponde al webhook registrado para los eventos sent, delivered, delivery_delayed, bounced y complained. `GARCILOGA_FINANCE_ALERT_EMAIL=1`. El destino temporal es el correo dueño de la cuenta Resend y el remitente es `onboarding@resend.dev`, el modo de pruebas de Resend, hasta verificar el dominio propio. La primera ejecución en producción (22 oct) completó `finance.daily`, con la importación de Stripe en «completed», y `notify.dispatch` sin errores.

## Validación

- TypeScript y `next build` correctos.
- `tests/integrations-notifications.test.mjs`: 9 pruebas que cubren firma, eventos, plantillas, conectores, ejecutor, despacho y webhook.
- `scripts/integrations-notifications-db-check.mjs` en PGlite: 10 verificaciones PASS. Cubren cola, turnos, reserva, espera, cola de fallidos, auditoría, bandeja, preferencias, supresión, eventos, RLS de la bandeja en la app y el programador.
- Suite completa: 754/759. Las 5 fallas ya existían en `main`.

## Reversión

`select cron.unschedule('garciloga-ops-runner')` detiene el ejecutor. Para apagar el envío de alertas, poner `GARCILOGA_FINANCE_ALERT_EMAIL=0`. Para apagar un trabajo programado, usar `update ops_schedules set enabled=false`. La migración es aditiva y no contiene `delete`: no se borran colas, historial ni supresiones (el registro del ejecutor crece unas 290 filas al día).
