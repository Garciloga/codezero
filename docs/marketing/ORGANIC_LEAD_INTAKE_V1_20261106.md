# Garciloga · Captación orgánica v1 (2026-11-06)

**Estado:** PR candidato, feature flag apagada por defecto. No habilita publicación ni anuncios de pago.

## Circuito

1. Botón público «Solicitar demostración» desde portada / Enterprise -> `/contact#demo`.
2. GET del contacto ofrece un formulario solo cuando `organicLeadReady` verifica configuración.
3. Cliente hace POST same-origin a `/api/marketing/leads`, sin clave sensible en navegador.
4. El servidor valida consentimiento, token HMAC de vida corta, origen explícito, campos, honeypot y límites globales/por email.
5. Reutiliza `crm_capture_lead` existente con actor administrativo configurado únicamente en servidor. El procedimiento registra/actualiza el prospecto, crea actividad y notificaciones privadas.
6. La notificación de email al administrador es opcional y usa `notifyNewLead` y el outbox existente. NO hay envío de marketing ni autorespuestas a prospectos.
7. El equipo autorizado consulta el caso en `/admin/crm/solicitudes`.

## Configuración requerida (solo secretos del servidor)

```env
GARCILOGA_LEAD_CAPTURE_ENABLED=0
GARCILOGA_LEAD_FORM_SECRET=<secreto-aleatorio-de-32-caracteres-o-mas>
GARCILOGA_LEAD_CRM_ACTOR_ID=<uuid-de-usuario-plataforma-activo-y-autorizado>
GARCILOGA_LEAD_ORIGIN=https://garciloga.com
GARCILOGA_OPERATIONS_ENABLED=1
NEXT_PUBLIC_SUPABASE_URL=<proyecto-autorizado>
SUPABASE_SECRET_KEY=<clave-servidor-existente>
```

- Habilitar la flag SOLO tras QA manual y comprobación de servidor de `crm_lead_intakes` y función `crm_capture_lead` con rol `service_role`.
- Para previews usar proyecto QA de Supabase y origin de la propia URL QA. No mezclar secretos de producción con Preview.
- No pegar secretos ni UUID personales en PR, chat, código o logs. Nunca pasar la clave de service role al cliente.
- Validar RLS/grants existentes: tablas privadas, sin lectura anon/authenticated.
- Comprobar formulario accesible en móvil/PC, SEO de contact, errores 4xx/5xx y rate-limiting; no tomar Vercel READY como prueba del registro.
- Si falta configuración o migración, el formulario permanece oculto y la ruta devuelve 404.

## Evidencia para aceptación

- `node --experimental-strip-types --test tests/organic-leads.test.mjs`
- `npm run typecheck`
- Prueba controlada con empresa ficticia en QA: POST -> una fila en `crm_lead_intakes`, un expediente CRM, una actividad y alertas privadas a personal autorizado. Reenvío -> ninguna fila duplicada.
- Leer los registros en `/admin/crm/solicitudes`. Comprobar que otros usuarios no pueden leerlos.
- Verificar con un navegador real y un correo de prueba. No enviar mensajes promocionales automáticamente.

## Siguiente fase (no incluida)

Atención comercial entrante con Nara, confirmación transaccional responsable, calificación, seguimiento consentido y recorrido de conversión/cobro. Evitar mensajes fríos masivos y preservar autorización del propietario para descuentos o costes.
