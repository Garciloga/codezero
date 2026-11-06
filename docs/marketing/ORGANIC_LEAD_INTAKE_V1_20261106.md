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
GARCILOGA_LEAD_ACK_ENABLED=0
GARCILOGA_LEAD_ACK_FROM=<remitente-corporativo-autorizado>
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


## Enrutamiento y confirmación comercial (segunda iteración)

- Cada solicitud añade `detail.qualification`: ruta (`enterprise`, `learning`, `talent` o `discovery`), rango de tamaño y versión `rules_v1`. Es clasificación determinista, **no una predicción de IA ni una puntuación sobre personas**.
- El personal autorizado puede consultar la ruta y tamaño aproximado en `/admin/crm/solicitudes`; la selección se hace solamente con producto y rango de empleados, sin analizar identidad, origen étnico ni otro atributo sensible.
- Confirmación transaccional opcional, **desactivada por defecto**. Con `GARCILOGA_LEAD_ACK_ENABLED=1` y remitente corporativo autorizado, el backend solicita una entrada idempotente al outbox existente con clave `crm-ack:<intake-uuid>`, aplicando supresiones existentes. **Entrada en outbox NO significa enviada o entregada**. No se añade a campañas, no se programa seguimiento ni se envían mensajes en frío.
- Antes de habilitar la confirmación real, verificar cuota gratuita de correo, dominio remitente, ejecución del dispatcher, estado `delivered` y opt-out/suppression. Mantener `0` sin esas pruebas.
- La bandeja privada ya existe en el código. No se creó una copia del CRM ni ninguna migración adicional.

## Guía comercial y observabilidad añadidas (tercera iteración)

- `/contact` incorpora una **guía interactiva** que orienta al comprador hacia casos de uso, documentación de módulos y solicitud con producto preseleccionado. Es contenido basado en reglas, no un chat generativo ni una promesa de capacidad productiva; no recopila datos personales por sí sola.
- `/contact?product=enterprise&source=linkedin#demo` conserva un origen declarado opcional y el interés seleccionado; ambos se validan por lista blanca antes del guardado.
- La bandeja privada de Harkat muestra un pequeño resumen real de solicitudes web: conteos de 7 y 30 días, intereses y fuentes. NO son visitas únicas, reuniones confirmadas, conversiones pagadas ni métricas de todas las redes.
- El resumen usa como máximo las **200 solicitudes más recientes**, incluidos otros canales; se indica expresamente cuando el resultado es una muestra y puede ser parcial.
- Las páginas son responsive, y `/contact` es dinámica para emitir tokens HMAC frescos. La guía puede verse sin configurar la captura, pero el formulario permanece oculto hasta activar las variables revisadas.
- Corrección de sanitización de nombres ante intentos de inyectar texto similar a cabeceras `Bcc:`, cubriendo saltos de línea y secuencias escapadas.
- QA: el flujo de almacenamiento/actividad y la deduplicación del outbox se probaron en Supabase QA dentro de transacciones revertidas; no se guardaron clientes ficticios ni correos.

**Límites:** aún no hay atención generativa, integración de mensajería comercial, agenda automática, confirmación de entrega de email, atribución publicitaria ni garantía de clientes. No se habilita ninguna publicación por medio de este PR.

## Fase de seguimiento consentido (cuarta iteración: candidatos, NO activada)

- `/api/cron/commercial-followup` usa la autenticación de trabajadores preexistente (`CRON_SECRET` o clave de worker) y comprueba `GARCILOGA_LEAD_FOLLOWUP_ENABLED=1`; por defecto responde desactivado. `vercel.json` registra una comprobación diaria a las **14:10 UTC / 08:10 CDMX** en el plan existente. No hay proveedor nuevo, anuncios ni acciones sobre Stripe.
- Solo evalúa solicitudes web creadas entre **72 horas y 7 días** antes y con `marketing_opt_in === true` más versión vigente de consentimiento, dirección de correo válida y CRM en fase `lead` o `contacted`; nunca contacta a clientes ganados, perdidos, en propuesta o con demo registrada.
- El correo se redacta sin precios ni promesas de citas, con un enlace público oficial correspondiente al interés y una vía para cancelar futuros seguimientos. Se limita a **10 correos como máximo por ciclo**, y la clave HMAC por dirección es única para toda la vida del sistema, por lo que **nunca se programa un segundo seguimiento para la misma dirección** desde este circuito.
- Los envíos no se realizan directamente: se solicitan al outbox ya existente con plantilla `crm.lead_followup` y supresiones activas. Registro `queued` no prueba envío ni entrega. La cola normal de operaciones entrega solo si existe proveedor y permiso de envío.
- `/marketing/preferencias` presenta un formulario de cancelación sin inicio de sesión. Su URL contiene UUID de la solicitud y HMAC verificable, no correo electrónico. El GET es de solo lectura; el POST firmado desactiva `marketing_opt_in` en solicitudes web previas del mismo correo y cancela seguimientos `queued` o `failed` asociados a esta integración. Un envío ya reclamado por el proveedor podría no poderse retirar.
- **No activar** `GARCILOGA_LEAD_FOLLOWUP_ENABLED` hasta revisar privacidad/legal, cuota del correo, cumplimiento de baja, protección contra carreras y el envío/recepción de pruebas con identidades autorizadas en QA. El diseño es una propuesta técnica todavía no certificada funcionalmente.

### Validaciones específicas que faltan

1. Contrato de privacidad y duración del consentimiento, verificado para el país aplicable; baja por correo real desde navegador móvil/PC.
2. Cron no autorizado devuelve 401; flag apagada no provoca escrituras; plantilla, ventana 72h y opt-in sin falsos positivos.
3. Dos ejecuciones simultáneas generan a lo sumo un evento de outbox por correo; preferencia de baja cancela pendientes, no afecta notificaciones transaccionales ajenas.
4. Entrega `delivered` de un correo autorizado de QA y trazabilidad de cuotas de Resend; no exigir E2E de toda Garciloga para revisar este frente.

## Doble autorización y simulación sin envío (sexta iteración)

- `GARCILOGA_LEAD_FOLLOWUP_ENABLED=1` permite ejecutar únicamente la selección de prospectos.
- `GARCILOGA_LEAD_FOLLOWUP_SEND_ENABLED=1` es una **segunda habilitación independiente** imprescindible para escribir al outbox. Sin ella el resultado del cron es `state: preview` y `wouldQueue` contabiliza prospectos que serían elegibles, sin insertar correos ni contactar personas.
- Ambos flags deben activarse solo tras QA, revisión legal del consentimiento, credenciales de remitente verificadas y límites de envío. Los dos vienen en `0` en `.env.example`.
- La bandeja privada indica si la automatización está desactivada, simulando elegibilidad o autorizada para encolar. El modo de simulación no afirma haber enviado ni entregado comunicaciones.

## Informe comercial verificable: etapas de prospectos web (quinta iteración)

- `/admin/crm/solicitudes` relaciona las solicitudes del sitio con `crm_accounts.stage` mediante el ID de expediente, deduplicando prospectos que enviaron más de un formulario.
- Muestra cuántos expedientes se encuentran actualmente en `lead`, `contacted`, `demo`, `proposal`, `won` o `lost`, y marca explícitamente las lecturas parciales.
- La etapa `demo` **NO acredita cita realizada**; `won` **NO acredita cobro**. Para conversión pagada hace falta una fuente contable/Stripe conciliada con ID de expediente y una prueba funcional real.
- Las consultas usan únicamente tablas privadas ya existentes, con autorización de personal de plataforma, y no añaden permisos públicos ni costos externos.
- La ruta `/marketing/preferencias` se protege desde `next.config.ts` con `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex` para reducir filtración del token firmado de baja en cabeceras, índices y cachés.
- Antes de activar seguimiento automático deben revisarse los posibles cruces entre baja y despacho ya reclamado por el proveedor; un envío en fase `sending` no puede garantizarse recuperable. No afirmar bajas universales más allá de este circuito.

## Confirmación de propiedad del correo (séptima iteración, DESACTIVADA)

- La casilla opcional comercial crea una **solicitud no verificada**. No puede recibir seguimientos por marcarla solamente: `followupStatus` requiere `marketing_email_verified_at`, `marketing_email_verified_for` y versión del consentimiento válidos en el registro exacto.
- Opcional: `GARCILOGA_LEAD_VERIFY_SEND_ENABLED=1`, remitente corporativo autorizado en `GARCILOGA_LEAD_VERIFY_FROM` y secreto de 32+ caracteres en `GARCILOGA_LEAD_VERIFY_SECRET` permiten solicitar al outbox un único correo **neutral de confirmación**, no publicidad. Todo permanece en `0` por defecto; no se habilita en esta rama.
- El correo invita a `/marketing/confirmar-correo?intake=...&token=...`; el token HMAC SHA-256 cubre el expediente, la dirección y fecha de recepción. No contiene la dirección en la URL y caduca a las **48 horas** desde la solicitud.
- **GET nunca modifica el consentimiento**. El prospecto pulsa confirmar, `POST /api/marketing/verify-email` comprueba firma, tiempo, casilla, origen de navegación y límite de frecuencia antes de actualizar la prueba de posesión del correo. Usa comparación optimista de JSONB para no pisar un cambio simultáneo de preferencias.
- Nara solo podrá considerar el seguimiento después de **72 horas** y con ambas autorizaciones separadas: correo verificado y envío comercial habilitado. El acuse transaccional anterior sigue siendo distinto.
- Harkat muestra `Correo confirmado` / `Pendiente de confirmar` / `No solicitó novedades`. No se considera venta ni reunión.
- QA requerida: correo realmente entregado, enlace abierto por receptor autorizado, POST real, lectura de CRM, baja simultánea, manejo de enlace expirado, control anti-abuso de confirmaciones y suplantación. El estado READY de un build no equivale a esas pruebas.

## Solicitudes de demostración registradas, sin prometer agenda (octava iteración)

- El formulario público diferencia `requestType=information` y `requestType=demo`, además de la preferencia `contactHorizon=flexible|soon|this_month`. Todos estos valores se validan con lista blanca; el formulario nunca envía fechas de citas, enlaces de Zoom ni reservas.
- El enlace desde la guía admite `/contact?product=enterprise&request=demo#demo`: preselecciona el interés y el tipo de solicitud. El formulario se reinicia al cambiar de ruta para no conservar un valor anterior incorrecto.
- Se guardan `detail.request_type` y `detail.contact_horizon` en el **mismo** `crm_lead_intakes` existente mediante el RPC de captura; no se crea una segunda base de prospectos ni se aplica una migración nueva.
- Harkat ofrece un filtro privado `demostraciones`, cuenta las **solicitudes** y muestra la preferencia del interesado. No las denomina reuniones agendadas, celebradas o cerradas. Tampoco cambia automáticamente `crm_accounts.stage` a `demo` por recibir el formulario.
- El filtro no ofrece una operación masiva de «Marcar todas leídas» para evitar actualizar por accidente solicitudes ajenas.
- **QA Supabase**: prueba transaccional de alta, actividad, campos de intención y conservación de etapa comercial; rollback y lectura posterior: 0 solicitudes y 0 contactos ficticios persistidos.
- Pendiente: prueba HTTP real desde navegador con la página desprotegida en un entorno QA y la variable `GARCILOGA_LEAD_CAPTURE_ENABLED=1` únicamente allí; sin estas condiciones, Vercel READY no certifica el formulario.

## Coordinación de demostraciones en Harkat · fase interna (novena iteración)

- Desde la pestaña privada **Harkat → Solicitudes → Demostraciones solicitadas** cada expediente web con `detail.request_type = demo` tiene una sección de coordinación. No crea un nuevo CRM y no hay pagos, invitaciones o llamadas a Calendar.
- Estados manuales: `requested → reviewing → proposal_ready → shared_manual → confirmed_manual → completed_manual`; puede terminar en `cancelled`. Todos los estados están etiquetados explícitamente como **internos**, no se presentan como disponibilidad/confirmación verificada por proveedores.
- `proposal_ready` almacena una propuesta **sin enviar** con horario de Ciudad de México (UTC−06:00), validado para un período futuro entre 30 minutos y 90 días. `shared_manual` exige que un operador confirme haber comunicado la propuesta por fuera. `confirmed_manual` exige confirmar por separado aceptación del interesado y agenda, más referencia manual (8–180 caracteres). `completed_manual` solo se admite tras la hora propuesta, con resultado `held` o `no_show` afirmado por operador.
- Ruta `POST /api/admin/crm/leads/demo`: requiere sesión vigente de personal owner/admin de plataforma, rechazo de sesión de soporte delegado, protección de Origin, rate-limit y formulario con tamaño y campos limitados. Rechaza operaciones en clientes ganados/perdidos y solicitudes no-web/no-demo. El update compara el JSONB leído para impedir que datos stale sobrescriban un cambio simultáneo.
- Al preparar un horario Harkat ofrece borradores en español e inglés, listos para revisar/copiar manualmente, con nombres saneados y advertencia expresa de que no existe reserva ni invitación. No contactan proveedores, no se envían y no modifican el calendario.
- La ruta de cancelación de comunicaciones también usa comparación optimista de `detail` con relectura acotada para no pisar los cambios de coordinación de demostraciones, ni una confirmación de correo concurrente.
- El mismo `detail.demo_coordination` conserva los últimos 20 cambios internos con fecha, estado previo/nuevo e ID del operador. **No es un libro mayor inmutable ni prueba de calendario**.
- La bandeja muestra distribución de estados dentro de los hasta 200 expedientes de la muestra; evita anunciar estadísticas globales cuando existe truncamiento.
- **QA aislada:** transacción `begin...rollback` comprobó alta de prospecto ficticio y actualización de `demo_coordination` manteniendo consentimiento; un cambio obsoleto no revirtió una baja posterior y el pipeline no pasó a `demo` solo por la solicitud.
- Pendiente: prueba autenticada POST/GET de la ruta en Vercel Preview con sesión owner de QA, sesión de cliente externo, concurrencia real de PostgREST, accesibilidad Android/PC, disponibilidad de agenda real y confirmación auténtica del interesado. No habilitar invitaciones automáticas hasta integrar un calendario autorizado y su propia validación de horarios.
- Las pruebas `tests/organic-demo-coordination.test.mjs` quedan en `prebuild`, sin convertir E2E generales en bloqueo de lanzamiento.

## Agenda comercial: consulta de disponibilidad real (décima iteración; conexión APAGADA)

- Se incorporó el adaptador de **Google Calendar FreeBusy en modo de solo lectura** para el calendario operativo de Garciloga. No es un calendario de cada empresa cliente, no consulta información del interesado y no requiere crear una segunda agenda. Es un acceso OAuth que el propietario deberá autorizar con el alcance mínimo `calendar.events.freebusy`.
- `GARCILOGA_DEMO_GOOGLE_FREEBUSY_ENABLED=0` por defecto. Al activarlo requiere cuatro secretos **solo de servidor**: `GARCILOGA_DEMO_GCAL_CLIENT_ID`, `GARCILOGA_DEMO_GCAL_CLIENT_SECRET`, `GARCILOGA_DEMO_GCAL_REFRESH_TOKEN` y `GARCILOGA_DEMO_GCAL_CALENDAR_ID`. No se implementa consentimiento OAuth automáticamente ni se solicita ningún token a ChatGPT/Google Calendar conectado externamente.
- Google se consulta exclusivamente a `https://oauth2.googleapis.com/token` (renovación OAuth) y `https://www.googleapis.com/calendar/v3/freeBusy` (ventana libre/ocupada). Sin credenciales completas **no se hace ninguna solicitud externa**; timeout, token revocado, calendario sin permisos, respuesta malformada o intervalos sin datos producen `unavailable`, nunca `available`.
- Política inicial configurable en una revisión futura: propuestas de lunes a viernes entre 09:00 y 18:00 `America/Mexico_City`, duración de **45 minutos** y **15 minutos de margen** (no se reserva ese margen). Son restricciones internas conservadoras, **no horarios publicados ni garantía de atención**.
- `POST /api/admin/crm/leads/demo/availability` es privada: solo personal owner/admin, rechaza sesión de soporte delegado, valida Origin, tasa, entrada y estado del expediente antes de consultar. Responde únicamente `available`, `busy`, `outside_policy` o `unavailable`, nunca datos de eventos ni credenciales.
- En Harkat el personal puede pulsar «Consultar Google Calendar (solo lectura)». Con integración activa, solo habilita «Preparar propuesta» ante resultado libre, y el backend repite FreeBusy **en el mismo POST que guarda** antes de actualizar el expediente mediante CAS. Con integración apagada, la propuesta sigue siendo manual y se etiqueta como **sin disponibilidad verificada**.
- **Un intervalo libre NO constituye reserva ni confirmación**: Google podría agregar una reunión entre la consulta y el envío. Siguen prohibidos los envíos, citas ficticias y eventos creados automáticamente. Para verdaderas reservas falta OAuth completado, verificación de titularidad del contacto y flujo explícito de aceptación e inserción de evento con protección contra doble reserva.
- Pruebas automáticas `tests/organic-demo-availability.test.mjs` usan un transporte HTTP simulado, sin acceder a Google. Comprueban horarios, cruces de intervalos ocupados, cortes del proveedor, OAuth fallido, endpoints fijos, respuestas sin datos personales y cero llamadas con función apagada.
- Fuente de API: https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query y https://developers.google.com/identity/protocols/oauth2/web-server

## Autonomía de respuesta a propuestas: aceptación de enlace (undécima iteración, APAGADA)

- El equipo de Harkat primero debe preparar el horario y marcar que comunicó la propuesta. Solo con estado `shared_manual` y `GARCILOGA_DEMO_RESPONSE_ENABLED=1` aparece un enlace firmado de respuesta en la vista **privada** del expediente.
- El enlace usa `GARCILOGA_DEMO_RESPONSE_SECRET` (32+ caracteres, solo servidor) y HMAC sobre **ID del expediente, correo normalizado, horario y revisión de la propuesta**, con caducidad de 48 horas a partir de `demo_coordination.updated_at`. No incluye correo ni datos de contacto en URL.
- El portador del enlace **puede responder, pero poseerlo no demuestra por sí solo titularidad del correo**. Por ello se prepara únicamente para compartir de forma manual por un canal de contacto verificado, sin envío automático ni marketing implícito.
- Página pública `/marketing/responder-demostracion`: GET es exclusivamente lectura, protegida mediante `no-referrer`, `noindex` y `no-store`. Muestra el horario con zona Ciudad de México, y botones para **«Este horario me funciona»** o **«Necesito otro horario»**; ambos ejecutan POST same-origin con tamaño limitado, rate-limit, token y expiración válidos.
- El primer POST guarda en el mismo `crm_lead_intakes.detail.demo_coordination` un estado `accepted_link` (aceptó tentativamente) o vuelve a `reviewing` (solicita otro horario). Se añade un movimiento `actor: prospect_link` a la historia limitada. No introduce una reserva, mensaje saliente, pago, evento en Google ni modificación de `crm_accounts.stage`.
- El registro usa comparación optimista del JSONB y la revisión HMAC depende de la fecha/etapa de propuesta: si un operador cancela, cambia el horario o la otra respuesta llega primero, el enlace anterior queda inválido y la escritura repetida no puede sobrescribir el resultado.
- `accepted_link` se distingue de `confirmed_manual`: el equipo deberá comprobar la disponibilidad real y registrar por separado la confirmación del calendario antes de afirmar que la cita existe.
- Test `tests/organic-demo-response.test.mjs` en `prebuild`: expiración, manipulación del enlace, repeticiones, cambios de etapa, correo, consentimiento comercial independiente y controles de API. Prueba SQL QA `begin/rollback` acreditó CAS de aceptación y rechazo del segundo intento. Readback `0` solicitudes ficticias.
- **Bloqueos de activación específicos:** prueba HTTP autenticada con solicitud QA y entrega manual del enlace al receptor autorizado, revisión de privacidad y almacenamiento de tokens, confirmación de calendario externo, cancelación y manejo de enlaces extraviados. Sin estas pruebas no activar el flag ni convertir la respuesta en una reserva real.

## Siguiente fase (no incluida)

Atención generativa con Nara y conocimiento aprobado, consentimiento legal y entregabilidad del seguimiento, solicitudes de cita verificadas y recorrido de conversión/cobro. Evitar mensajes fríos masivos y preservar autorización del propietario para descuentos o costes.
