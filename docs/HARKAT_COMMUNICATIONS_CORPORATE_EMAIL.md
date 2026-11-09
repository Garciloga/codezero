# Harkat · Comunicaciones con correo corporativo (PR #666)

## Propósito

Permitir al propietario redactar mensajes que parezcan correos personales normales,
con asunto, negritas, cursivas, enlaces HTTPS, imágenes incrustadas y adjuntos.
Sin banners forzados ni píxeles de tracking. La segmentación comercial del CRM
(clientes, prospectos, perdidos y churn) sigue siendo independiente del formato.

## Remitente oficial

- `From: Isaac García <isaac.garciloga@garciloga.com>`
- `Reply-To: isaac.garciloga@garciloga.com`
- Resend `garciloga.com` aparece **verified** y **sending enabled** al 9-nov-2026.
- La recepción en Resend está desactivada: esto **no es un error** si Zoho u
  otro proveedor maneja el MX del dominio y la dirección puede recibir.
- No reemplazar ni añadir MX de Resend solo para habilitar la salida.
- Verificar una prueba real de respuesta desde Gmail/Outlook a la bandeja de Zoho.
- El dominio verificado permite remitentes con ese dominio, pero no certifica
  por sí solo la disponibilidad del buzón para recepción.

## Módulos y datos nuevos

- `app/admin/crm/comunicaciones`: editor y preview de audiencia.
- `app/admin/crm/comunicaciones/[id]`: edición y adjuntos de borradores.
- `lib/harkat/communications-email.mjs`: renderer de HTML escapado y `cid:`.
- `lib/harkat/communications-resend-adapter.mjs`: contrato de entrega futura
  con `from`, `reply_to`, adjuntos base64 e idempotencia.
- `harkat_communication_attachments`: metadatos asociados a borradores.
- Bucket **privado** `harkat-communication-attachments` en Supabase Storage.
- No se permite acceder por URL pública a los adjuntos. La vista privada genera
  enlaces temporales para imágenes solo tras autorizar al propietario.

## Límites provisionales de los adjuntos

- 3 MiB por archivo, 10 archivos, hasta 18 MiB por borrador.
- PDF, PNG, JPEG, GIF, WebP, TXT, CSV, DOCX, XLSX y PPTX.
- Se validan MIME, extensión y cabecera binaria.
- No se aceptan HTML, SVG, ejecutables ni formatos Office con macros.
- Los adjuntos permanecen privados, no incluidos en ninguna campaña ni envío.
- El cuerpo puede contener marcas `[[imagen:img-...]]`; el renderer solo
  genera `src=cid:...` para imágenes realmente asociadas al borrador.
- No hay escaneo antivirus conectado: debe instalarse antes de admitir archivos
  de fuentes no confiables o ampliar tamaños o formatos.

## Configuración requerida (sin publicar secretos)

El API REST de Resend emplea la variable de servidor `RESEND_API_KEY`.
No usar `NEXT_PUBLIC_` ni pegar llaves en chats, issues, commits o páginas.
Si se necesita una llave dedicada, crear una con permiso exclusivo de envío
y restringida al dominio desde el panel de Resend; guardarla en variables de
entorno de Vercel solo para el servidor.

El adaptador se niega a contactar al proveedor si falta cualquiera de:
- `HARKAT_EMAIL_SEND_MODE=resend`
- `HARKAT_EMAIL_SENDING_APPROVED=1`
- `RESEND_API_KEY`
- Identificador de trabajo y autorización registrada por el sistema.

**NO activar estos flags todavía.** El adaptador no tiene en este PR
un worker que se llame a sí mismo: son preparativos para el envío futuro,
no una función de envío disponible al usuario.

## Antes de habilitar la entrega real

1. Aplicar y verificar las migraciones de borradores y adjuntos en un entorno
   autorizado; revisar el bucket como privado y sin policies abiertas.
2. Crear outbox idempotente, estados, logs y métricas; registrar bounces.
3. Proveer botón de prueba dirigido **solo** al propietario y validar
   SPF/DKIM, respuesta en Zoho y render en Gmail/Outlook/móvil.
4. Los emails comerciales deben llevar consentimiento documentado, razón social
   y mecanismo de baja verificable. No omitir la baja para parecer personales.
5. Bloquear envíos a archivados, suprimidos, correos sin permiso, duplicados
   y contactos fuera del segmento, verificando **antes de cada despacho**.
6. Considerar límites reales del plan Resend (plan Free anunciado como
   100 correos/día y 3,000/mes; verificar la cuota disponible del usuario).
   Sin recurrir a una suscripción de pago sin aprobación.
7. Revalidar enlaces, documentos, antivirus/escaneo y preferencias si se
   expone a empleados; mantener acceso owner-only en esta fase.

## Pruebas y despliegue

- `node --test tests/harkat-communications-*.test.mjs`
- `npm run typecheck`
- `npm run build` y preview funcional (requerirá las migraciones instaladas).
- No enviar correos ni modificar producción por solo abrir el PR.

## Prueba segura al buzón del propietario

Existe una ruta `POST /api/admin/crm/comunicaciones/prueba` exclusiva del
propietario; no acepta destinatario libre y utiliza solamente
`isaac.garciloga@garciloga.com`. Es una prueba explícita accionada desde
la interfaz, nunca una campaña. Se registra un idempotency key por prueba
y el estado de aceptación de Resend en la tabla de auditoría.

Requiere además `HARKAT_EMAIL_TEST_ENABLED=1`. Si faltan claves o flags,
el botón no se habilita. No se han configurado estas variables ni enviado
correos en este PR. El resultado `accepted` significa aceptado por el
proveedor y **no** entrega a la bandeja.

Para probar un borrador comercial con seguridad se envía solo al propietario
como mensaje de prueba, sin interpretarlo como autorización para terceros.
La comunicación comercial real seguirá requiriendo un enlace de baja
funcional y un registro individual de consentimiento.

## Bloque adicional: audiencia congelada y bajas firmadas

- `lib/harkat/communications-audience-server.ts` recorre toda la cartera en
  páginas de 250; rechaza listas incompletas o de más de 10,000 registros.
- `POST /api/admin/crm/comunicaciones/preparar` solo admite propietario:
  crea hasta 1,000 destinatarios mediante la RPC `harkat_prepare_communication`
  en una única transacción. No se envía nada.
- La RPC revalida cuenta, estado CRM, organización y contrato, exclusión de
  archivados y consentimiento documentado. Si difiere un solo destinatario,
  revierte toda la preparación sin listas parciales.
- Una campaña preparada queda bloqueada para ediciones y cambios de adjuntos.
  Puede volverse a borrador mediante la RPC `harkat_reset_communication`.
- `lib/harkat/communications-unsubscribe.mjs` genera un HMAC-SHA256 por
  destinatario; el enlace no expone email ni identificador CRM.
- `GET /comunicaciones/baja` **no muta** datos (resiste prefetchers).
  `POST /api/comunicaciones/baja` exige token válido, y marca
  `marketing_opt_out_at`. Los comunicados operativos quedan separados.
- Se necesita la variable de servidor `HARKAT_UNSUBSCRIBE_SECRET`, generada
  con al menos 32 caracteres aleatorios y estable a largo plazo. Sin esa
  variable los enlaces no son válidos; nunca exponerla al cliente.
- El sistema mantiene `status='prepared'` como estado de **no envío**.
  La cola, scheduler, rebotes y métricas se desarrollarán en otro bloque.

### Validación SQL QA, 9 de noviembre de 2026

Se aplicaron cuatro migraciones (1920, 1930, 1940, 1950) al proyecto de QA
`garciloga-qa`; no se aplicaron al proyecto de producción `codezero`.
Se verificó:
- Las cinco tablas están activas y tienen RLS habilitada.
- `authenticated` no puede consultar los borradores y `anon` no
  puede acceder a destinatarios.
- `authenticated` no puede llamar la RPC de preparación;
  `service_role` sí puede.
- El bucket de adjuntos es privado.
- Cero destinatarios preparados al terminar la verificación.
Los avisos informativos del Supabase advisor tipo `RLS Enabled No Policy`
sobre estas tablas son intencionales: se revocaron los permisos de
`anon` y `authenticated`; las acciones se realizan únicamente
mediante el backend autorizado.

El PR sigue sin crear un envío masivo real. Para campañas comerciales
futuras será necesario además registrar aceptación del proveedor, bajas,
rebotes, cuotas y revalidar cada destinatario en el momento del envío.

## Motor de envío individualizado (fase siguiente, apagada)

Se añadieron:
- `harkat_communication_delivery_jobs`, una fila única por destinatario, con
  historial de `queued`, `claimed`, `accepted`, `retry`, `suppressed`
  y `uncertain`.
- `harkat_communication_dispatch_quotas`, reservas diarias atómicas
  conforme a `America/Mexico_City`. Máximo configurado por aplicación
  predeterminado: **5 mensajes por día**; tope absoluto en SQL: 100/día.
- `harkat_queue_communication` crea la cola solamente para una campaña ya
  preparada, después de una acción explícita del propietario.
- `harkat_delivery_eligible` revalida archivo, consentimiento,
  opt-out, contactos, etapa CRM, organización y contrato justo antes del
  despacho. Si falta una dependencia crítica, la verificación devuelve
  **false**, nunca asume que el destinatario es elegible.
- `harkat_claim_communication_batch` reclama hasta 3 correos por ejecución
  (máximo 5 por llamada SQL), con bloqueo transaccional
  `FOR UPDATE SKIP LOCKED` y reservas diarias.
- `harkat_finish_communication_job` requiere el token del reclamo, registra
  el ID de Resend y distingue aceptación de entrega real.
- `harkat_set_communication_paused` permite al propietario pausar/reanudar
  una campaña sin borrar la cola. La pausa no cancela mensajes ya aceptados
  ni peticiones en vuelo.
- `POST /api/internal/harkat-delivery` es la única ruta de ejecución del
  motor, protegida con un Bearer secret exclusivo de servidor.

La cola **no** se procesa en segundo plano a menos que se configure un
cron/ejecutor deliberadamente: este PR **no registra un cron de Vercel**,
ni cambia la configuración de producción. El modo salida real exige:
`HARKAT_BULK_SEND_ENABLED=1`,
`HARKAT_EMAIL_SEND_MODE=resend`,
`HARKAT_EMAIL_SENDING_APPROVED=1`,
`HARKAT_DELIVERY_CRON_SECRET` (al menos 32 caracteres),
`RESEND_API_KEY`,
`HARKAT_UNSUBSCRIBE_SECRET`,
`NEXT_PUBLIC_APP_URL`.
La interfaz de programación también exige por separado
`HARKAT_BULK_QUEUE_ENABLED=1`.
No se configuró ninguna de estas variables para esta entrega.

**No activar estos switches antes de probar lo siguiente en una QA con
CRM completo:** crear consentimiento probado, preparar campaña, encolar,
verificar salida de prueba e inbox, comprobar supresión/archivado,
desuscripción, pausa de emergencia y límite diario.

### QA y dependencias

Se instalaron además las migraciones del outbox y de pausa en
`garciloga-qa`. En la verificación inicial QA no tenía aún la tabla
`crm_outbound_account_archives` (presente en producción); por tanto la
elegibilidad devuelve `false` y no se permite intentar envíos en ese
ambiente hasta integrar la migración canónica de archivos CRM. No se
crearon trabajos de entrega ni se transmitieron correos.

El proveedor Resend retiene las claves de idempotencia durante 24 horas;
por seguridad no se reciclan automáticamente trabajos con resultado
incierto, pues una respuesta 5xx o un timeout no demuestra que no se haya
enviado el mensaje. Los `429` explícitos pueden reprocesarse de forma
limitada, sin sobrepasar la cuota diaria.
