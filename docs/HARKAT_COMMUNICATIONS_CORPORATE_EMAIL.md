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


## Bloque 2026-11-09: entrega real, comprobantes y horario

### Prueba real fuera de Harkat (sin prospectos)
El 9-nov-2026 se envió un único correo técnico desde
`Isaac García <isaac.garciloga@garciloga.com>` hacia
`isaac.garciloga@garciloga.com` mediante el conector Resend. El
identificador devuelto por el proveedor fue
`01a1c1b0-75f5-7aa0-8523-7943c6ef90be`.

La API de Resend reportó **delivered**, con creación a las
`2026-11-09 19:02:09.803Z`. El webhook ya activo
`https://codezero-nine.vercel.app/api/webhooks/resend` registró
`email.sent` y `email.delivered`, ambos con resultado **success**.
El segundo evento se obtuvo por ID de webhook y el payload confirmó
`from`, `to`, `email_id` y `message_id`.

Esto demuestra autenticación del dominio, aceptación por el proveedor,
entrega al servidor destino y webhook activo. **No** acredita todavía
que el usuario lo haya visto en Recibidos de Zoho ni que una respuesta
al remitente haya llegado correctamente. Tampoco fue una prueba del
worker Harkat: se utilizó Resend directamente.
**Se enviaron cero correos a clientes y prospectos**.

### Recibos auditables de Harkat

- `20261110202000_harkat_communications_webhook_receipts.sql`:
  auditoría con un registro por `svix-id`, sin cuerpos de correo ni
  secretos, y columnas independientes para sent, delayed, delivered,
  bounced, complained, suppressed y failed.
- Se amplía el webhook ya existente en vez de registrar uno nuevo.
  La validación criptográfica con `verifyResendWebhook` ocurre ANTES
  de procesar eventos de Harkat o notificaciones.
- `HARKAT_WEBHOOK_RECEIPTS_ENABLED=1` en el servidor habilita la
  persistencia independiente de los comprobantes Harkat. Por defecto,
  este indicador permanece ausente/apagado para preservar la operación
  previa. No habilitar hasta instalar la nueva migración de producción.
- Los mensajes individuales llevan la etiqueta interna
  `harkat_job` para resolver el caso en que el webhook llega antes
  que la respuesta de la API; si la etiqueta no está presente, se usa
  el ID de proveedor persistido.
- Solo se asocia un evento cuyo remitente coincide con el remitente
  corporativo definido, con un único destinatario y cuya identidad
  coincide exactamente con el trabajo registrado.
- `20261110203000_harkat_communications_reputation_guard.sql`:
  conserva el ID temprano firmado durante un timeout; detiene
  una campaña Harkat después de una queja o dos rebotes permanentes,
  sin suspender otras notificaciones de la plataforma.

### Programación

- Se agregó `GET /api/cron/harkat-communications` a
  `vercel.json`, una ejecución por hora (`0 * * * *`, **UTC**).
- La ruta requiere el `CRON_SECRET` de Vercel y **dos switches**
  independientes, `HARKAT_SCHEDULED_DISPATCH_ENABLED=1`
  y `HARKAT_BULK_SEND_ENABLED=1`.
- El trabajador aplica además los controles de Resend, consentimiento,
  consentimiento de origen, bajas, horario programado y cuota diaria.
- Un cron registrado pero no autorizado responde **204 sin envíos**.
  No se ha habilitado ningún switch ni conectado un scheduler externo.
- El horario de campaña se guarda en UTC a partir del horario local
  de Ciudad de México. La invocación horaria puede retrasar el
  comienzo hasta el siguiente corte de hora.
- Un cron de Vercel tiene uso de funciones; antes de activar, revisar
  cuota del proyecto. No contratar servicios adicionales.

### QA y producción

Las migraciones de recibos y protección de reputación se aplicaron
solo en `garciloga-qa`; se verificaron tabla privada, función
restringida, trigger de protección, ausencia de campañas y eventos.
`crm_outbound_account_archives` sigue faltando en QA: el sistema
prohíbe envío cuando no puede confirmar esa exclusión.

**No fusionar PR #666 ni activar envíos comerciales** sin:
1. reconciliar la migración CRM de archivados en QA;
2. completar una prueba funcional desde Harkat al buzón corporativo,
   con imágenes y adjuntos;
3. verificar llaves servidor, webhook receipt y eventos de rebote;
4. revisar cuota de Resend y condiciones de privacidad/bajas;
5. activar por separado los switches de preparación, programación,
   despacho y cron, con una campaña de prueba de audiencia controlada;
6. terminar los controles funcionales pendientes en Vercel Preview.


### Segunda prueba: HTML con imagen CID y adjunto

El 9-nov-2026 se envió **una segunda prueba individual al mismo
buzón corporativo**, con asunto «Prueba técnica — imagen y archivo
adjunto Garciloga» y `email_id`
`01a1c1b8-0ac2-798b-bc35-92a8ae275d80`.

- Remitente y destinatario: `isaac.garciloga@garciloga.com`.
- HTML sencillo, con `<img src="cid:garciloga-prueba">`.
- Archivo `garciloga-diagnostico.txt` (`text/plain`, 73 bytes).
- Archivo `garciloga-diagnostico.png` (`image/png`, 113 bytes).
- Estado confirmado en Resend: **delivered**.
- La consulta de archivos adjuntos de Resend encontró **ambos**
  archivos con el tipo MIME correcto. Esto demuestra la capacidad del
  proveedor y la serialización de esos datos, **no** que el
  consumidor haya abierto el correo o que Zoho haya desplegado la
  imagen. Tampoco certifica la ruta de Harkat, que sigue apagada.
- Ningún cliente o prospecto recibió estos dos mensajes de prueba.


### QA: control completo de datos sin enviar correos

Tras comparar el esquema de `crm_outbound_account_archives` de producción
con QA, se añadió la migración
`20261110204000_harkat_crm_archives_qa_parity.sql`, que crea exactamente
la estructura original en QA, con llave primaria, dos foreign keys,
`archived_at`, RLS y permisos de servicio. No se copió ninguna fila de
producción. La consulta posterior confirmó que existe, está protegida
y no deja consultar los archivos a cuentas normales.

Se ejecutó en QA un test SQL **en transacción con ROLLBACK** usando
una empresa y contacto totalmente sintéticos con email
`harkat-qa-20261109@example.invalid`. El test exigió que todas
las siguientes operaciones pasaran sin error: crear borrador,
consentimiento de prueba documentado, preparar exactamente un destinatario,
encolar exactamente un trabajo, reclamarlo con cuota,
registrar un webhook simulado de entrega, finalizar el trabajo,
registrar una queja de spam, pausar automáticamente la campaña y
bloquear ese destinatario. El bloque SQL finalizó sin excepción.

Después del rollback se verificó **0 cuentas CRM**, **0 campañas**,
**0 trabajos**, **0 recibos** y **0 preferencias sintéticas** en QA.
**No se invocó la API externa de Resend durante ese test** y
no se transmitió nada desde el motor Harkat.


### QA: exclusión posterior a preparar una campaña

Se realizó un segundo test sintético dentro de una transacción con
`ROLLBACK`: se preparó y encoló un prospecto de prueba con consentimiento
documentado; **después** se archivó la cuenta en
`crm_outbound_account_archives`. La reclamación de la cola devolvió
cero trabajos para envío y el registro se cambió a `suppressed`.
Tras el rollback se comprobaron cero cuentas, archivos, campañas y
trabajos residuales. Tampoco se llamó a Resend. Esta verificación
cubre un cambio de elegibilidad entre la preparación y el despacho.


## 9-nov-2026 · Bajas de un clic, registro de consentimiento y diagnóstico

### Encabezados de cancelación (RFC 8058)
Además del pie de baja visible, los correos `marketing` y
`product_update` generados por Harkat contienen:
- `List-Unsubscribe: <https://.../api/comunicaciones/baja/one-click?rid=...&token=...>`
- `List-Unsubscribe-Post: List-Unsubscribe=One-Click`

Esta es la forma de evitar que los proveedores de correo tengan que
buscar el enlace de baja en el cuerpo. `GET` no realiza cambios y la
ruta de un clic solo implementa `POST`; el token HMAC verifica
el destinatario sin exponer su correo en la URL. El formulario
tradicional `/comunicaciones/baja` reutiliza la misma mutación de
preferencias, que siempre marca `marketing_opt_out_at`. Los mensajes
estrictamente operativos no añaden cabeceras comerciales.

El campo REST `reply_to` se manda como array de direcciones, y
el remitente sigue siendo exactamente
`Isaac García <isaac.garciloga@garciloga.com>`.
No se han añadido píxeles de seguimiento, banners ni plantillas forzadas.

### Centro de consentimiento del propietario
- `/admin/crm/comunicaciones/preferencias`: acceso exclusivamente
  del propietario; inspección de registros existentes y últimos
  cambios realizados con evidencia.
- `harkat_manage_communication_preference`: función SQL
  `SECURITY INVOKER`, solo `service_role`; exige contacto CRM
  conocido, propietario activo, acción válida y fuente con
  evidencia verificable para registrar consentimiento.
- La función rechaza **volver a autorizar** desde el formulario
  a quienes ya se dieron de baja o quedaron bloqueados. No
  borra bloqueos por rebotes o quejas. Se necesitará un
  proceso independiente para un nuevo consentimiento posterior.
- `harkat_communication_preference_audit` registra las
  modificaciones del propietario con fuente y fecha; RLS
  habilitada, sin permisos de usuarios regulares.
- En la interfaz, marcar la casilla de confirmación explícita
  es obligatorio para el alta comercial. No se considera
  consentimiento la simple importación desde Apollo, una
  lista externa o una etapa del CRM.

### Diagnóstico seguro
El Centro de Comunicaciones muestra exclusivamente al
propietario qué **variables de entorno** están presentes y
qué interruptores están activados, sin leer ni mostrar sus
valores. Un servidor configurado no equivale a una
certificación operativa ni autoriza campañas masivas.

### QA
Se aplicó `20261110205000_harkat_communications_consent_admin.sql`
únicamente a QA, con RLS y revocación de lectura/ejecución
a usuarios comunes. Se ejecutó una transacción sintética que
verificó alta con evidencia, baja comercial, rechazo de
reconsentimiento accidental y dos registros de auditoría.
Se hizo `ROLLBACK`; QA regresó a cero campañas y colas.

Se probó además que una persona que se da de baja
**después de encolar** cambia a estado `suppressed`
antes de que el despachador pueda seleccionar ese trabajo.
No hubo envío real ni datos sintéticos residuales.

### Pendientes de activación
Verificar en el propio Harkat un envío autenticado a la
cuenta del propietario con archivo y CID, inspeccionar el
correo y las respuestas en Zoho, configurar los secretos
servidor de Vercel sin exponerlos, comprobar las migraciones
en producción antes de fusionar, y terminar un recorrido
operativo antes de activar ningún switch de campaña.


## 9 de noviembre: pruebas desde Harkat con comprobantes propios

- Se añadió `20261110210000_harkat_test_delivery_receipts.sql`:
  cada correo de prueba individual hacia la dirección corporativa puede
  registrar los eventos Resend `sent`, `delivered`, `bounced`,
  `complained`, `suppressed`, `delayed` y `failed`.
  Los eventos se vinculan por `harkat_test` o por el ID de proveedor
  tras validarse la firma del webhook existente. Nunca se consideran
  pruebas comerciales a contactos del CRM.
- El remitente, el destinatario y el cuerpo se conservan tal como
  Garciloga los define. El envío de prueba está restringido por
  `HARKAT_EMAIL_TEST_ENABLED`, la credencial privada de Resend y
  la sesión del propietario, con máximo tres intentos por hora.
- En la vista de borrador se muestran los últimos intentos y si fueron
  aceptados, entregados, rebotados o quedaron sin conciliación.
  No confundir `accepted` con `delivered`.
- El webhook firmado registra el evento por `svix-id` de forma
  idempotente, conserva comprobantes que lleguen antes de la
  respuesta de envío y evita que eventos posteriores antiguos cambien
  el estado de entregado.
- El editor muestra ahora una **vista previa HTML sin envío** basada
  en el generador real de mensajes, reemplazando `cid:` por imágenes
  con URL privada firmada temporalmente para el propietario.
  La vista está dentro de un iframe con `sandbox` y política
  `no-referrer`.
- Se valida que todas las imágenes mencionadas en el cuerpo existan
  antes de reservar un intento de prueba para no crear falsos envíos.

### Pruebas QA
La migración del historial de pruebas fue instalada en
`garciloga-qa`. Una transacción completamente revertida verificó:
evento de entrega temprano, creación de estado `accepted`,
idempotencia ante el mismo `svix-id`, y no degradación cuando
el evento `sent` llega después. La verificación posterior mostró:
cero intentos reales de prueba, cero recibos, cero campañas y cero
trabajos de envío, con RLS y permisos exclusivos para el servidor.

Se añadió `tests/harkat-communications-self-test-receipts.test.mjs`,
que usa una llamada Resend **simulada** con un mensaje y dos adjuntos
(incluida una imagen CID) para validar serialización,
identificador de prueba y correlación del webhook. No envía correo.

**Pendiente**: configuración protegida del `RESEND_API_KEY` en
Vercel Preview para este proyecto, activación exclusiva de prueba
de propietario, test autenticado en la interfaz real y comprobación
de correo/respaldos en Zoho. Nunca activar envío masivo como parte
de esta prueba.


### Finalización de una campaña completamente procesada

Se añadió `20261110211000_harkat_communications_completion.sql`:
`harkat_finalize_ready_communications` cierra en
`completed` solamente campañas `queued` que tienen al menos
un destinatario y cuyos trabajos están todos en estado
`accepted` o `suppressed`. Una campaña con `queued`,
`retry`, `claimed` o `uncertain` sigue abierta
y no se marca como finalizada.

El motor invoca esa función después de cada lote, también
si no hay nuevos destinatarios reclamados, para reparar
interrupciones previas del proceso. El panel muestra
«Distribución procesada», no «Todos entregados»:
un acuse de Resend es diferente de un evento de entrega
al servidor destinatario.

La migración se aplicó únicamente a QA. Se probó con datos
sintéticos en una transacción que terminó con `ROLLBACK`:
una campaña con trabajo `accepted` pasó a `completed`;
otra con trabajo `uncertain` permaneció `queued`.
No se invocó ningún servicio de envío externo.


### Preparación segura de la prueba en Vercel Preview (9-nov-2026)

La URL pública y la publishable key de **Supabase QA** fueron
configuradas como variables de entorno restringidas a la rama
`feature/harkat-mass-communications-foundation-20261109`,
sin modificar la base ni las variables de producción.

Se configuró también el identificador público
`HARKAT_TEST_EXPECTED_SUPABASE_PROJECT_REF=lfbviwinvgcydgcpfezp`.
`harkatSelfTestQaEnvironment` exige simultáneamente:
- `VERCEL_ENV=preview`
- URL `https://lfbviwinvgcydgcpfezp.supabase.co`
- identificador esperado de QA.
La comprobación ocurre antes de hacer consultas o envíos en la ruta
owner-only; el editor oculta el botón cuando no se cumple.
También se añadió una prueba unitaria contra configuración de
producción o dominios falsos.

**Pendiente del propietario**: en Vercel, confirmar o añadir la variable
servidor `SUPABASE_SECRET_KEY`, en `Preview` y SOLO para esa rama,
usando la clave secreta perteneciente a **Supabase QA**, no la de
producción. No copiarla en chats, tickets o GitHub. La credencial
de servicio global para otros despliegues no debe sustituirla.
Tras guardar las variables, crear una nueva Preview para que
el entorno de runtime tenga la configuración correcta. No
habilitar `HARKAT_BULK_SEND_ENABLED` ni otras variables de campañas.

La disponibilidad de Resend y la presencia de sus variables no
demuestran la coincidencia de la clave de servicio con QA.
Un fallo de credencial o sesión debe detener la prueba, no
enviar por otro entorno.

## Pipeline ligado a evidencia · 16 noviembre 2026

Decisión del propietario: **enviado confirmado → Intentando contactar;
respuesta humana verificada → Contactado**. Preparación, cola, aceptación
incierta, fallo, apertura o entrega por sí sola no prueban una respuesta.
No se retroceden etapas avanzadas, pausadas, archivadas, ganadas o perdidas.

Migración aplicada en producción con autorización expresa el 17 noviembre 2026:
`20261117002240_harkat_email_pipeline.sql`. El trigger transaccional procesa
la aceptación confirmada o recibos autenticados `sent`/`delivered` hacia
`contacting`, nunca hacia `contacted`. Registra una actividad y evidencia
privada, deduplicada por trabajo y tipo de evento; no recorre ni modifica
prospectos históricos durante la migración.

La respuesta exige remitente exacto del destinatario original,
`In-Reply-To` igual al RFC Message-ID real registrado del proveedor,
buzón corporativo correcto, fecha posterior al trabajo, autenticación del
remitente verificada y mensaje no automático. No se guarda asunto/cuerpo,
no se ejecutan instrucciones del correo y no se correlaciona por asunto.
Solo backend service_role puede registrar la evidencia. El ID RFC se lee
por GET del proveedor después de la aceptación; nunca se inventa ni se
supone igual a su ID de API. Un fallo de esa lectura no reenvía el mensaje.

**Puertos separados y apagados por defecto:**
- `HARKAT_PIPELINE_SYNC_ENABLED=1`: reconciliación de hasta tres IDs RFC por
  pasada del despachador, solo campañas marketing/prospects, sin nuevos envíos por esa reconciliación. Se priorizan los trabajos más antiguos y un lote necesita varias pasadas; las lecturas fallidas quedan pendientes para diagnóstico, nunca se interpretan como respuestas. Si la credencial de envío no permite consultas, configurar una credencial de lectura autorizada en HARKAT_RESEND_READ_API_KEY; no ampliar permisos ni cambiar claves automáticamente.
- `HARKAT_REPLY_INGEST_ENABLED=1`: permite al worker de recepción invocar
  POST `/api/internal/harkat-delivery` con `action:record_reply`.
- `HARKAT_REPLY_INGEST_SECRET`: credencial propia, distinta del secreto del
  despachador. Guardar en el servidor; nunca en navegador, repositorio o chat.
- El despachador conserva su autorización y banderas originales. La nueva
  credencial de recepción no puede despachar campañas.

El cuerpo de recepción contiene solo `reply` con `source:zoho`,
`sender_authenticated:true`, `automatic:false`, `mailbox`, `message_id`,
`in_reply_to`, `from` y `received_at`. Estas afirmaciones las debe derivar
un conector backend autenticado de Zoho de evidencia de transporte y correo,
no de JSON del navegador ni del texto del mensaje. El endpoint no descarga
ni interpreta cuerpos. Respuestas automáticas/DSN/OOO y remitentes no
verificados deben excluirse antes de llamar al puerto; las no correlacionadas
quedan sin avance y necesitan conciliación, no una asociación aproximada.

**Pendiente operativo explícito:** no hay lector OAuth/worker Zoho instalado
por este cambio. Debe conectarse al buzón existente y obtener metadatos
verificados; no se modifica MX ni se sustituye Zoho por otro proveedor.
La migración está instalada: trigger activo, RLS y permisos service_role verificados, sin trabajos ni eventos previos. El avance tras envío queda instalado en la base; el avance tras respuesta no está operativo hasta conectar ese lector y validar el ciclo real. No se han enviado pruebas ni correos a prospectos. El propietario autorizó merge, migración y despliegue mediante «Hazlo». El identificador de la migración es el asignado por Supabase, alineado con el archivo del repositorio; no se alteró el historial remoto.

## Presentación comercial individual con dossier

El propietario abre Harkat → Cuentas → detalle de un prospecto activo.
«Ver presentación y dossier» guarda/reutiliza una vista previa privada, sin cola ni envío.
«Enviar presentación comercial con dossier» dirige la plantilla aprobada a un solo contacto seleccionado.
Incluye siete imágenes CID y el PDF comercial original; se comprueba SHA-256 de los ocho archivos.
La plantilla empaquetada vive en `assets/harkat-commercial`, fuera de `public`, y se incluye exclusivamente en el trazado de la ruta privada.
No se crea una página o dossier adicional. Se conserva la versión aprobada
`de517720b9e0600aeeaaca44270fb0946f717c9f9ca0dc1e3a1613c66b69af50`.
Los CID se separan por versión y correo para respetar la unicidad global existente sin cambiar el contenido visible.

La preparación y la cola de exactamente un destinatario son transaccionales y revalidan consentimiento, bajas, archivo, idioma español y pertenencia del contacto.
La reserva privada por versión/correo impide duplicados entre clics, cuentas y reintentos.
La reclamación inmediata se limita al trabajo de esa campaña, con la misma cuota diaria del motor existente; no despacha otros prospectos por ese clic.
El cron existente puede procesar trabajos pendientes autorizados, sujeto a los mismos controles.
Pausa o baja posteriores a la vista previa bloquean la salida.
No se reintentan automáticamente resultados inciertos; se muestra su estado existente.

El correo aceptado por Resend puede avanzar a Intentando contactar mediante el trigger instalado.
Aceptación, entrega y respuesta se muestran separadamente. Zoho sigue sin lector conectado; Contactado por respuesta no está operativo.
Publicar el botón no constituye una orden de enviar a prospectos: la acción expresa del propietario en cada ficha autoriza ese destinatario.

Migración del botón: `20261117051847_harkat_commercial_template.sql`, aplicada en producción con autorización expresa «Fusiona y despliegalo». Se usa el número asignado por Supabase; no se altera historial remoto. RLS y permisos de las RPC verificados, con cero campañas/trabajos al instalar. El despliegue no envía correos por sí solo. La recuperación de hilos sigue apagada y Zoho sin conexión; el trigger de envío confirmado no depende de esa bandera.

## Corrección del acceso al envío · 17 noviembre 2026

Publicado mediante PR #728: el control «Enviar al siguiente prospecto» se muestra en la parte superior de Harkat para el propietario, incluso sin seleccionar una ficha. El POST `send_next` selecciona un único prospecto/contacto de la audiencia completa con permiso comercial e idioma español, excluye pausas y reservas de la versión/serie, y reutiliza el envío individual existente. No inicia un envío desde una visita GET ni crea una programación.

Cada formulario lleva un identificador de solicitud y fecha UTC. El rate limit transaccional permite una ejecución de ese identificador por día y se rechazan formularios de días anteriores: repetir el POST no selecciona una segunda persona. Se conservan la reserva por versión/correo y la reclamación limitada a esa campaña. No hay SQL nuevo ni cambios de credenciales.

Si no hay contacto o permiso, se muestra un resultado específico y accesos a contactos, permisos, idiomas e historial. El formulario de una ficha sin correo conserva sus botones visibles deshabilitados y dirige al control superior. Nunca se inventan correos, consentimiento o idiomas.

Consulta de solo lectura al conector Apollo el 17 noviembre: cero contactos guardados, `total_entries=0`. Esto no prueba ausencia de contactos en todo Harkat; sí impide asumir que las fichas de empresas importadas desde Apollo aporten correos. No se hizo enriquecimiento, compra de créditos, sincronización externa ni envío. La publicación del cambio debe distinguirse de tener una audiencia habilitada con datos reales.

## Diagnóstico visible del intento de envío · 17 noviembre 2026

El propietario reportó 15 clics sin resultado visible. El código anterior colocaba el aviso antes del recuadro, pero la redirección saltaba a `#envio-comercial`, pudiendo dejar el aviso fuera de la vista. No existían eventos de resultado en los logs de esa ruta; por tanto no se atribuye una causa exacta a cada clic histórico.

La inspección de metadatos de producción mediante `list_tables` reportó 2,362 cuentas, 1,102 filas de contactos, 0 preferencias comerciales, 0 registros de país/idioma y 0 campañas/trabajos. Las filas de contactos no equivalen a correos válidos, idioma o permiso; tampoco el resultado previo de Apollo permitía inferir que Harkat estuviera vacío. No se ejecutó SQL remoto ni se modificaron registros para diagnosticar.

Ahora la visita del propietario hace una comprobación de solo lectura antes de habilitar el envío. El panel muestra correos únicos revisados, permisos faltantes y empresas con país/idioma, junto al motivo y los enlaces existentes para completar datos. Una comprobación incompleta o fallida no habilita la acción. Visitar, refrescar y volver a comprobar no reservan ni envían mensajes.

El POST mantiene el formato de formulario y la redirección para clientes sin JavaScript. Para el componente interactivo devuelve JSON privado sin caché: estado, campaña si existe, diagnóstico y un nuevo identificador de solicitud. El resultado se anuncia y se hace visible dentro del mismo panel, con estado pendiente y exclusión de clics simultáneos. Una respuesta perdida o incierta bloquea nuevos intentos hasta revisar el historial; se conserva la protección del servidor frente a POST repetidos. No se reintenta el proveedor desde el navegador.

Los logs registran códigos de resultado, referencias UUID y causas de configuración por categoría; no registran emails, cuerpo, evidencia de consentimiento ni secretos. El envío requiere la credencial dedicada en producción, como el worker existente. No se activan flags ni se marcan permisos o idiomas automáticamente.

QA local reproducible: `node scripts/qa-harkat-commercial-feedback.mjs`. Usa el componente real en un servidor de loopback con respuestas sintéticas, sin sesión de aplicación, proveedor o DB remota. Cubre bloqueo previo, resultado dentro del viewport móvil, solicitud pendiente, repetición, aceptación simulada y enlace de campaña, pérdida de respuesta y sesión caducada. No constituye una E2E autenticada con correo real.
