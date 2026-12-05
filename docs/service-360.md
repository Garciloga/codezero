# Garciloga Service 360°

La operación de clientes contratantes empieza en `/service-360/[organizationId]`. El acceso se ofrece desde el equipo cuando la sesión tiene un derecho comercial vigente y un rol autorizado. El soporte de plataforma, Harkat interno, Comunicaciones y el webhook actual de Resend mantienen sus flujos. Se reutilizan organizaciones, membresías, sesiones y derechos comerciales. El espacio de Garciloga registrado como interno queda excluido del nuevo módulo.

## Alcance y dependencias

| Bloque | Entrega de esta fase | Dependencias y trabajo pendiente |
| --- | --- | --- |
| 1. Arquitectura | Organizaciones existentes, marcas, unidades de negocio, departamentos y roles de atención gestionados localmente | Equipos, sucursales, horarios, agentes externos y permisos personalizados |
| 2. Omnicanal | API externa bidireccional por marca, canal e hilo y adaptadores de texto para WhatsApp Business Cloud API y correo con Resend, con webhooks firmados y estados del proveedor, además de chat web y formulario por marca | Identidades verificadas, adaptadores para otros proveedores, multimedia y certificación con credenciales de sandbox |
| 3. Tickets | Alta manual, prioridades, estados base, reapertura, cierre, notas internas, filtros, búsqueda por asunto y categoría auditada. Vinculación de duplicados con bitácora y sugerencias por asunto y marca | Identidad del cliente, adjuntos internos, fusión de contenido, escalamiento y tiempo real |
| 4. Distribución | Asignación manual y automática por disponibilidad configurada, turnos o asistencia y capacidad. Distribución por prioridad, departamento, habilidades e idioma desde supervisión. El simulador conserva sus reglas ficticias | Unidades de negocio, historial del cliente y procesamiento programado de la cola |
| 5. Customer 360° | Expediente de contacto, empresa y canal preferido, vínculo manual e historial de tickets. Agente responsable, compromisos, estado de acceso verificado al portal, satisfacción agregada para supervisión e intercambio opcional de recuentos hacia Harkat | Productos, documentos y escalamiento |
| 6. Analítica | Recuentos operativos, comparativa e historial diario de FRT, TTR, CSAT y cumplimiento del SLA, filtros por marca y canal, muestras y CSV | Más KPI, dimensiones, métricas por horario laboral y mapas de calor |
| 7. SLA y automatizaciones | Plazo por prioridad, alertas, escalamiento y constructor con previsualización, activación y auditoría para creación, reapertura, aviso y vencimiento. Recordatorios de SLA con confirmación por supervisión y calendario laboral semanal con cierres completos y horarios especiales por fecha para vencimientos nuevos | Más eventos, acciones e integraciones externas |
| 8. Nara IA | Sugerencias extractivas desde artículos publicados de la organización, selección de evidencia y envío explícito por un agente | Clasificación, intención, urgencia, sentimiento, traducción, resumen, QA asistida y reportes |
| 9. Calidad | Revisión supervisada de tickets resueltos o cerrados con pesos, nombres y guías configurables para Claridad, Resolución y Protocolo con evidencia por revisión, formulario v1 y aprobación por otra persona con permiso de supervisión y registro de auditoría | Plantillas con más criterios y contratos autorizados con Prisma y Evaluaciones 360° |
| 10. Workforce | Vista de carga y capacidad con turnos, descansos, fichaje activo, Presence Shield y ausencias y vacaciones aprobadas de Time Off También muestra 28 días de entradas y siete días de demanda estimada por promedio del día de la semana en UTC | Necesidades de personal e histórico de cobertura |
| 11. Formación | Sugerencias desde la revisión registrada de Calidad, con enlaces al programa público Customer Support y referencia al formulario y a la revisión del ticket Supervisión puede asignar la práctica al agente responsable y consultar el estado que registra ese agente | Sincronización de progreso y contratos con Prisma y Evaluaciones 360° |
| 12. Portal | Creación de una solicitud y consulta automática o manual de respuestas durante siete días desde el navegador de origen. La vista elimina el acceso local y oculta el historial cuando el servidor confirma que venció o que el canal se desactivó. El portal autenticado ofrece guías públicas y artículos de ayuda publicados por empresa con búsqueda en título y contenido. Muestra estado, referencia y marca asignada de los tickets vinculados después de una concesión explícita por supervisión a una cuenta con correo verificado Los supervisores pueden compartir y retirar hasta diez PDF de 512 KiB por ticket, con autorización verificada en cada descarga La configuración por marca ofrece tres paletas claras y oscuras para chat y formularios. Los clientes verificados pueden evaluar una solicitud terminada | Otros formatos, archivos grandes e identidad visual personalizada |
| 13. Telefonía | Registro manual auditable y adaptador Twilio preparado para eventos de fin de llamada firmados. Simulación independiente | QA con el proveedor, control de llamadas, IVR, colas, transferencias, grabaciones con consentimiento y transcripción |
| 14. Interfaz | Centro de operaciones, bandeja y administración inicial, diseño adaptable y textos en ES, EN, PT y FR | Resto de vistas, prueba visual de temas y dispositivos, entorno Android |
| 15. Seguridad | RLS por organización, permisos, FK compuestas, auditoría y límite de escritura de tickets y notas por actor y empresa | Límites de canales externos, retención, cifrado de contenido, privacidad por país y pruebas de canales, portal y grabaciones |
| 16. Comercial | Registro contractual por asiento en el catálogo y derecho existente como mecanismo de acceso | Precio y alcance comercial aprobados, identificadores y reconciliación en Stripe Test |
| 17. Simulador | Una empresa ficticia con tres marcas, cinco departamentos, veinte agentes, tres supervisores, diez canales, evaluaciones, alertas SLA y recomendaciones de Nara simuladas. Los eventos del proveedor actualizan la bandeja de `/service-360/demo` en memoria | Verificación de los flujos de operación simulados restantes |
| 18. Certificación | Guía de uso, prueba SQL aislada y reversión operativa inicial | Suite completa, fixtures de integración, QA multinavegador, Android y evidencia de sandbox |

## Seguimiento de desarrollo del PR #890

| Entrega | Verificación focalizada local | Pendiente |
| --- | --- | --- |
| Workforce · demanda | PASS · `tests/sql/service360-routing.sql`. Ventana de 28 días, días con cero entradas, promedio y aislamiento. | Histórico de cobertura y estimación de dotación. |
| Calidad · aprobación | PASS · `tests/sql/service360-quality-reviews.sql`. Separa revisión y aprobación, evita duplicados y registra auditoría. | Criterios personalizables y sincronización con Prisma y Evaluaciones 360°. |
| Calidad · ponderación | PASS · `tests/sql/service360-quality-reviews.sql`. Configura tres pesos, detecta formularios desactualizados y conserva la evidencia de cada revisión. | Verificación de campo. |
| Calidad · criterios | PASS · `tests/sql/service360-quality-reviews.sql`. Guarda nombres y guías para los tres criterios, controla versiones y conserva el texto en las revisiones históricas. | Plantillas con más criterios y verificación de campo. |
| Comercial · registro por contrato | PASS · `tests/commercial-catalog.test.mjs` y `tests/sql/service360-isolation.sql`. Activa derechos por asiento para un contrato vigente y mantiene el módulo fuera del checkout. | Precio y alcance aprobados, claves de productos y precios en Stripe Test, reconciliación. |
| Tickets · categoría | PASS · `tests/sql/service360-isolation.sql`. Valor, número de revisión y auditoría. | Categorías personalizadas, fusión y detección de duplicados. |
| Nara · borrador extractivo | PASS · `tests/service360-nara-reply.test.mjs` y `tests/sql/service360-nara-evidence.sql`. Extrae de artículos publicados del ticket autorizado y deja el envío bajo control del agente. | Clasificación, resumen, traducción, QA asistida, reportes y evaluación de campo. |
| Telefonía · historial y adaptador | PASS · `tests/service360-twilio.test.mjs`, `tests/sql/service360-calls.sql` y `tests/sql/service360-twilio.sql`. Registro manual, firma, permisos, auditoría y reintentos. | Credenciales de sandbox, control de llamadas, IVR, colas, grabación y transcripción. |
| SLA · recordatorios | PASS · `tests/sql/service360-sla-reminders.sql`. El vencimiento genera un recordatorio para supervisión, con confirmación idempotente y auditoría. | Verificación del trabajo programado en QA. |
| CSAT · portal, indicadores y expediente | PASS · `tests/sql/service360-csat.sql` y `tests/service360-metrics-report.test.mjs`. Evalúa el cliente verificado y supervisión consulta las ventanas y el CSV. | Verificación del flujo autenticado en QA de campo. |
| Tickets · duplicados | PASS · `tests/sql/service360-isolation.sql`. Incluye vínculo, retiro, ciclos, reintentos y sugerencias por asunto. | Fusión de contenido y comparación por señales adicionales. |
| Customer 360° · estado del portal | PASS · `tests/sql/service360-customer-portal.sql`. Concesión vigente, supervisión de otra empresa y revocación. | Productos y documentos del expediente. |
| SLA · calendario laboral semanal | PASS · `tests/sql/service360-sla-calendar.sql`. Permisos, horario, fin de semana, cambio de hora, retiro y vencimientos históricos. | Verificación de campo. |
| SLA · festivos y cierres | PASS · `tests/sql/service360-sla-closures.sql`. Permisos, auditoría, día cerrado, retiro y reactivación. | Verificación de campo. |
| SLA · horarios especiales | PASS · `tests/sql/service360-sla-date-overrides.sql`. Apertura extraordinaria, sustitución por cierre, retiro y protección de vencimientos históricos. | Verificación de campo. |
| Verificación local | PASS · `node scripts/service360-sql-local.mjs` ejecuta la misma lista de migraciones y fixtures SQL que el runner de Docker, en memoria. | Las pruebas de proveedor, HTTP y concurrencia siguen en el runner nativo. |

Las pruebas usan datos ficticios en PostgreSQL local desechable. El QA de campo se reserva para el cierre, con usuarios y credenciales de prueba de cada integración.

## Operación inicial

- **Administración.** Un propietario o administrador de la organización con el derecho `service_360` vigente puede añadir marcas, unidades de negocio y departamentos, y dar a un miembro activo acceso de agente, supervisor o lectura. Si el derecho requiere asiento, el miembro también debe tenerlo asignado mediante el sistema comercial.
- **Supervisión.** Abre un ticket para revisar su estado, prioridad, notas y el historial de cambios. Usa «Guardar asignación» para transferirlo a un agente elegible o devolverlo a la cola con «Sin asignar». Los eventos se registran en la misma transacción que el cambio y excluyen el texto de los tickets y notas.
- **Agentes.** Abre la bandeja, usa «Crear ticket», selecciona la marca y el departamento cuando se conozcan, o selecciona un caso para actualizar estado y prioridad y agregar una nota. Para reabrirlo, cambia su estado a «Abierto». Las notas son visibles para el personal autorizado de esa organización.
- **Nara.** En tickets con canal activo, el agente puede buscar palabras clave en los artículos publicados de su organización. Nara propone un fragmento literal cuando hay evidencia suficiente. La inserción en el borrador y la puesta en cola requieren acciones separadas del agente.

## API de canales externos

Cada cuenta está vinculada a una marca. Un administrador la registra en **Configuración → API de canales externos**. El backend valida la licencia vigente y obtiene la organización, marca e hilo de la cuenta autenticada. Los eventos pueden crear tickets o añadir mensajes a un ticket existente. El nuevo mensaje actualiza la posición del ticket en la bandeja y conserva su estado. En el detalle se muestran hasta 50 mensajes recibidos y 50 respuestas salientes recientes.

1. Genera una credencial aleatoria de 256 bits en el entorno de la integración y conserva el valor en su gestor de secretos. Para obtener la huella en una terminal con OpenSSL:

   ```sh
   service360_token="s360_$(openssl rand -hex 32)"
   printf '%s' "$service360_token" | openssl dgst -sha256
   ```

2. En Service 360°, registra el nombre, la marca y los 64 caracteres hexadecimales de la huella. Despliega la cuenta y copia la ruta. El valor de la credencial permanece en el emisor. La huella permanece fuera de las lecturas de usuarios.
3. Envía un `POST /api/service-360/channels/<id>/events` por HTTPS, con `Authorization: Bearer <credencial>` y `Content-Type: application/json`. Ejemplo de cuerpo:

   ```json
   {"eventId":"event-001","threadId":"conversation-042","subject":"Solicitud de entrega","body":"Quisiera confirmar la fecha de entrega."}
   ```

   Los identificadores aceptan hasta 128 caracteres alfanuméricos, guion, guion bajo, punto y dos puntos. El cuerpo HTTP tiene un máximo de 64 KiB. El asunto admite 200 unidades UTF-16 y el mensaje 8.000. Usa una cuenta y un despliegue de QA para datos de prueba.

| HTTP | Significado y tratamiento |
| --- | --- |
| 201 | Evento aceptado y persistido. Devuelve el ID del ticket. |
| 200 | La misma cuenta ya recibió ese evento con el mismo contenido. Devuelve el mismo ticket. |
| 409 | El identificador de evento ya existe con un hilo o contenido diferente. Corregir el identificador o la carga antes de repetir. |
| 429 | Se alcanzó el límite de 120 eventos nuevos por minuto por cuenta. Esperar el valor de `Retry-After` y repetir con el mismo identificador. |
| 503 | Error transitorio. Repetir con espera progresiva y el mismo identificador. |
| 400, 401, 413, 415 | Revisar el esquema, la autorización, el tamaño o el tipo de contenido antes de repetir. |

Cambiar la credencial invalida la anterior. Revocar la cuenta detiene el ingreso y conserva sus tickets y mensajes. La recepción y el registro de auditoría se confirman en la misma transacción.

### Respuestas y confirmaciones

Una persona con permiso de escritura puede usar **Poner respuesta en cola** desde el ticket del canal. La bandeja distingue respuesta en cola, en proceso, envío confirmado y entrega sin confirmar. La confirmación representa el resultado que informa el conector acerca del envío. El acuse al destinatario depende de las capacidades del proveedor.

El conector usa la misma credencial para enviar dos tipos de `POST` a `/api/service-360/channels/<id>/deliveries`:

| Operación | Cuerpo JSON y comportamiento |
| --- | --- |
| Reclamar | `{"action":"claim"}`. Devuelve HTTP 204 si no hay una respuesta lista o HTTP 200 con `deliveryId`, `leaseToken`, `leaseUntil`, `threadId`, `body` y `attempt`. El permiso de envío dura dos minutos. |
| Confirmar | `{"action":"ack","deliveryId":"<uuid>","leaseToken":"<uuid>","outcome":"sent"}`. Usa `retry` para un fallo temporal o `failed` para uno definitivo. Repetir la misma confirmación conserva el resultado. Un permiso vencido o sustituido devuelve HTTP 409. |

Usa `deliveryId` como clave de idempotencia en el proveedor o en un registro duradero del conector. El identificador se conserva en cada reintento. Si el proveedor pudo aceptar el mensaje antes de perder la confirmación, reconcilia el resultado antes de repetir el envío. Tras un fallo temporal, la cola usa esperas de 15, 30, 60 y 120 segundos y deja la respuesta sin confirmar al agotarse cinco intentos. La cuota de entrega es de 240 solicitudes por minuto por cuenta. Tras HTTP 429 se aplica `Retry-After`.


## WhatsApp Business Cloud API

El adaptador recibe mensajes de texto y eventos de estado de Meta en `/api/service-360/whatsapp/<appKey>`. El webhook verifica el desafío y el HMAC del cuerpo original. En un mismo lote se pueden recibir eventos de varias cuentas. Cada una se resuelve por la pareja WABA y número de negocio registrada en el despliegue. La identidad del remitente usada para responder se cifra con AES-256-GCM y el hilo usa un ID opaco. Mantén estable la clave de enrutamiento para conservar la continuidad de los hilos. [Webhooks de Meta](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/) · [Mensajes de WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages)

En QA, registra en **Configuración → API de canales externos** una cuenta dedicada por número de negocio. Configura `SERVICE360_WHATSAPP_CONFIG` como secreto del servidor. Cada propiedad de primer nivel corresponde a un `appKey`. La estructura de ejemplo usa valores de marcador:

```json
{
  "sandbox": {
    "appSecret": "<secreto de la aplicación Meta>",
    "verifyToken": "<token de verificación elegido>",
    "routingKey": "<32 bytes aleatorios en 64 caracteres hexadecimales>",
    "accounts": [
      {
        "wabaId": "<ID de WhatsApp Business Account>",
        "phoneNumberId": "<ID del número de negocio>",
        "channelId": "<UUID de la cuenta en Service 360°>",
        "channelToken": "<credencial s360_ de esa cuenta>"
      }
    ]
  }
}
```

Usa la cuenta solo para el adaptador. Repite la configuración con un nuevo canal al cambiar de número. Registra la URL del webhook y el token de verificación en Meta y suscribe el campo `messages` de las cuentas de prueba. Define el secreto de Supabase del entorno de QA en el servidor. El adaptador procesa texto con número de remitente y los estados enviado, entregado, leído y fallido. Los demás tipos de contenido están pendientes de integración.

Una persona autorizada pone la respuesta en cola en el ticket. El envío de texto queda limitado a 24 horas desde el último mensaje del usuario. El proceso de trabajo opera una entrega por ejecución y exige una versión Graph y un token del número configurado. Para una prueba explícita con un destinatario de QA, configura `SERVICE360_WHATSAPP_GRAPH_VERSION`, `SERVICE360_WHATSAPP_ACCESS_TOKEN` y los secretos del entorno, y ejecuta:

```sh
node scripts/service360-whatsapp-send-once.mjs sandbox <channelId> --send
```

La base de datos reserva el intento antes de la llamada a Graph. Un HTTP 429 devuelve la entrega a la política de reintentos de la cola. Una respuesta ambigua queda sin confirmar para evitar repetir un envío que Meta pudo haber aceptado. Las confirmaciones firmadas de Meta se asocian al mensaje y aparecen junto al estado de salida de Service 360°. Los estados de lectura y entrega prevalecen frente a notificaciones anteriores. [API Graph de WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-phone-number/message-api) · [Política de WhatsApp Business](https://business.whatsapp.com/policy)

## Correo con Resend

El webhook dedicado es `/api/service-360/resend`. Configura allí `email.received`, `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed` y `email.suppressed`. La ruta interna `/api/webhooks/resend` conserva su función. Service 360° valida la firma sobre el cuerpo original y resuelve la cuenta si detecta un único buzón registrado. Después coteja el destino en el mensaje recuperado por la API. Las respuestas automáticas y los destinatarios desconocidos o ambiguos se descartan. El receptor prioriza texto plano y convierte HTML sin texto plano a texto legible, sin ejecutar código ni descargar recursos externos. La consulta admite hasta 512 KiB de detalle. El HTML enriquecido y los adjuntos quedan pendientes. La dirección del remitente permite agrupar mensajes, pero su titularidad requiere un flujo de verificación independiente. [Correo recibido](https://resend.com/docs/webhooks/emails/received) · [Consulta del correo recibido](https://resend.com/docs/api-reference/emails/retrieve-received-email)

En un despliegue de pruebas, registra una cuenta de canal por buzón. Asigna su marca desde Configuración y prepara el secreto `SERVICE360_RESEND_CONFIG` con `webhookSecret`, `routingKey` (32 bytes en hexadecimal) y `accounts`. Cada cuenta contiene `channelId`, `channelToken`, `mailbox`, `sendFrom` y opcionalmente `allowedSenders` para permitir únicamente direcciones de prueba. Usa `SERVICE360_RESEND_RECEIVING_KEY` y `SERVICE360_RESEND_SENDING_KEY` en el entorno servidor. Mantén estable la clave de enrutamiento. El destinatario de la respuesta se cifra y cada alias exige el mismo remitente del hilo original. Configura la recepción del buzón y sus alias y verifica el dominio de envío en el sandbox antes de habilitar una prueba de entrega.

En la bandeja, filtra por cuenta, abre el ticket y usa «Poner respuesta en cola». En un sandbox autorizado, ejecuta `node scripts/service360-resend-send-once.mjs <channelId> --send` para procesar una entrega. La opción explícita habilita la llamada real al proveedor. Conserva la misma clave en los reintentos durante un máximo de 23 horas desde el primer intento. En «Respuestas salientes» aparecen los estados firmados del proveedor. Los rebotes, quejas y supresiones detienen nuevas entregas de esa cuenta al destinatario afectado. [Envío de correo](https://resend.com/docs/api-reference/emails/send-email) · [Idempotencia](https://resend.com/docs/dashboard/emails/idempotency-keys) · [Eventos de entrega](https://resend.com/docs/webhooks/emails/delivered)

## Chat web y formulario de contacto

En **Configuración → Chat web y formularios**, el administrador elige la marca, el tipo de canal y el nombre que verá el visitante. «Publicar canal web» crea una cuenta dedicada. «Abrir enlace público» permite compartir su página en `/service-360/web/<canal>`. Los canales se filtran en la bandeja y los agentes responden desde el ticket. Desactivar el enlace detiene la entrada y la consulta pública. Los tickets siguen en la bandeja.

El chat acepta mensajes sucesivos en el mismo ticket. El formulario acepta una solicitud por conversación y el visitante puede consultar la respuesta. Ambos consultan mensajes cada 15 segundos mientras la página está visible. El navegador guarda una credencial aleatoria por canal. PostgreSQL solo recibe su huella y la usa dentro de esa cuenta. El acceso dura siete días desde la apertura. Cambiar de navegador o borrar el almacenamiento impide recuperar la conversación. Las visitas no se asocian a una cuenta de cliente verificada.

El intercambio utiliza texto plano. Incluye límites por cuenta y conversación y muestra los 50 mensajes entrantes y las 50 respuestas más recientes. Cuando la bandeja marca una respuesta como enviada, significa que el servidor la incluyó en una consulta del navegador. La página independiente omite el soporte interno de Garciloga. Los documentos, la identidad del portal y el widget embebible quedan pendientes.

## Expediente Customer 360°

En **Clientes**, los usuarios con permiso de gestionar tickets pueden registrar un contacto con nombre, empresa, correo, teléfono y canal preferido. El correo se normaliza y es único dentro de la organización. La búsqueda por nombre se procesa mediante un formulario POST. Al abrir un ticket, «Vincular cliente» permite seleccionar su expediente. El historial muestra hasta 50 tickets vinculados, ordenados por actualización. Cada vínculo se valida por organización y la auditoría conserva identificadores y operaciones. Los datos de contacto no se copian a la auditoría.

Desde el expediente, los supervisores asignan un agente responsable con membresía, asiento y rol de atención vigentes. Si el agente deja de ser elegible, aparece como no disponible hasta que un supervisor cambie el responsable. La baja de la membresía retira la asignación. Esta responsabilidad corresponde al expediente y cada ticket conserva su propia asignación operativa.

Los agentes con permisos de escritura registran compromisos y su fecha límite. La vista permite editar, completar y reabrir compromisos, y separa pendientes y completados. Los pendientes vencen al terminar su fecha límite en UTC. Los cambios se registran por revisión y la auditoría conserva fecha, estado y actor. El texto del compromiso permanece en el expediente.

El administrador de la organización puede habilitar **Compartir recuentos con Harkat** en Clientes. Por defecto está deshabilitado. El Customer 360° interno de Harkat consulta una cuenta ganada que esté asociada a una organización activa con licencia vigente y autorización de intercambio. La consulta requiere un propietario activo de Garciloga y devuelve tres números para los tickets creados en los últimos 30 días: total, abiertos o pendientes y resueltos o cerrados, según su estado en el momento de lectura. Retirar el permiso impide las lecturas posteriores. El contrato no devuelve IDs de tickets, contactos, mensajes ni datos comerciales hacia Service 360°.

## Adaptadores simulados y camino a telefonía

En `/service-360/demo`, abre «Simular proveedor». WhatsApp Business, correo, Messenger, Instagram Direct, chat web, formulario, SMS, Telegram y API aceptan entradas y confirmaciones de respuesta ficticias. Telefonía genera eventos de llamada entrante, atendida, finalizada o perdida. Cada hilo crea un ticket en la bandeja ficticia. Una llamada finalizada resuelve el ticket y una perdida lo deja pendiente. Los eventos repetidos o fuera de secuencia no cambian el estado. «Restablecer simulación» limpia los casos y eventos de la sesión. El simulador funciona en memoria del navegador.

Para telefonía real se propone **Twilio Programmable Voice** en una subcuenta dedicada. Harían falta el Account SID y el Auth Token de la subcuenta para validar firmas de webhooks, un número de prueba autorizado y su configuración de webhook de voz y callback de estado. Para operaciones salientes, si se aprueban, se requiere además una clave API con permisos mínimos y su secreto. Los secretos se guardan del lado del servidor. Las credenciales Test sirven para simular operaciones de API compatibles. La recepción de llamadas y callbacks reales se certifica por separado con un número de prueba autorizado.

Para los demás canales externos del simulador, Messenger e Instagram requieren una aplicación Meta y activos de prueba autorizados, tokens de acceso de los activos y secretos de verificación y firma del webhook. Telegram requiere un bot de prueba, su token y un secreto para el webhook. SMS puede compartir la subcuenta Twilio y necesita un remitente de prueba y la configuración de callbacks de Messaging. Las credenciales de WhatsApp y Resend se detallan en sus secciones anteriores.

El adaptador real tendrá que resolver la organización y la marca usando el destino de la llamada en una vinculación previamente verificada. El identificador del proveedor y el identificador de evento se usan para mantener el hilo y deduplicar entregas. Antes de habilitar grabaciones o transcripción hacen falta revisión legal del consentimiento y la retención, almacenamiento privado, permisos y auditoría. Esta entrega no configura números ni conecta proveedores.

## Distribución automática de tickets

La distribución está desactivada por defecto. Un supervisor puede habilitarla desde **Distribución automática** en la bandeja. Cada agente elegible debe tener una capacidad de 1 a 100 tickets activos y una ventana de disponibilidad de 2, 4 u 8 horas. Guardar con «Conservar disponibilidad» permite ajustar el cupo manteniendo la ventana vigente. «No disponible» la termina de inmediato. Los tickets abiertos y pendientes ocupan capacidad.

Los tickets nuevos, manuales o recibidos por un canal, se pueden asignar al entrar. Entre los agentes elegibles se elige la proporción más baja de tickets activos sobre su cupo, se favorece a quien lleva más tiempo sin asignación automática y se usa el identificador como último desempate. Un supervisor puede distribuir hasta 25 tickets de la cola por ejecución, en orden de prioridad y antigüedad. Los tickets siguen sin asignar cuando se agota la capacidad. Las transferencias manuales siguen disponibles para supervisores, incluso por encima del cupo automático. La auditoría distingue los tickets asignados al ingresar de los distribuidos desde la cola.

En **Reglas por departamento** se puede exigir pertenencia al departamento, un idioma por defecto y hasta doce códigos de habilidades. En **Elegibilidad del agente** se registran sus departamentos, idiomas y habilidades. El reparto exige todas las habilidades de una regla activa. Usa códigos de 1 a 32 caracteres con letras ASCII, números, guiones o guiones bajos, separados por comas, por ejemplo `billing, refund`. Los tickets sin regla de departamento ni idioma explícito se reparten por disponibilidad y capacidad.

**Departamento de entrada por canal** aplica un departamento a los tickets nuevos del canal. Al crear un ticket manualmente se puede elegir su idioma. Los supervisores pueden cambiar departamento e idioma en **Requisitos de distribución** de un ticket abierto o pendiente sin agente. El idioma explícito reemplaza el idioma por defecto del departamento. La cola salta los casos sin agentes compatibles y continúa por prioridad con los demás. La clasificación del idioma es manual o por regla de entrada.

### Horarios y señales de asistencia

En **Fuente de disponibilidad**, un administrador elige una fuente por organización. **Ventana manual** conserva el comportamiento anterior. **Turno programado** usa el turno vigente de Time Tracking, incluyendo turnos nocturnos y de cobertura. **Turno y asistencia activa** exige además una sesión de trabajo del mismo turno que esté abierta, sin descanso, comida ni revisión pendiente. **Turno y entrada verificada por Presence Shield** también exige evidencia `VERIFIED` de la marca de entrada aceptada de esa misma sesión. Las marcas provisionales no cumplen ese requisito.

Las fuentes de Time Tracking requieren licencia vigente y acceso del agente al módulo. Si falta un turno o evidencia aplicable, la persona queda fuera del reparto en ese modo. La disponibilidad se calcula al distribuir. El panel muestra disponibilidad y capacidad por agente, sin copiar horarios, ubicaciones ni marcas de asistencia al expediente. Los turnos se mantienen en Time Tracking. Las ventanas manuales conservan su vencimiento original cuando se cambia de fuente. Ningún modo cierra sesiones de asistencia ni modifica tickets asignados.

En **Ausencias de Time Off**, un administrador con licencia vigente del módulo puede seleccionar **Considerar ausencias aprobadas** y guardar. La regla está desactivada por defecto y se aplica a las cuatro fuentes de disponibilidad, tanto al asignar tickets nuevos como al distribuir la cola. Para jornadas completas, usa el calendario local del empleado y respeta los días excluidos de la solicitud. Para permisos parciales, usa el intervalo aprobado por Time Off, desde el inicio hasta antes del fin. La disponibilidad vuelve a calcularse cuando termina o se cancela una ausencia, o si vence la licencia. Service 360° muestra la disponibilidad y registra los cambios de configuración. Los motivos, documentos y fechas de cada solicitud se consultan en Time Off con los permisos correspondientes.

## SLA de resolución

La administración fija o retira un plazo por prioridad desde «Configuración». El ticket congela su vencimiento al crearse con la regla vigente en ese momento. Por defecto cuenta minutos naturales. Cambiar la prioridad del ticket conserva su vencimiento. Editar o retirar una regla afecta únicamente a altas futuras. Una reapertura recupera la obligación de resolver el mismo ticket con su vencimiento original. Los tickets sin regla de origen quedan sin vencimiento.

**Calendario laboral del SLA** permite elegir la zona horaria, los días de atención y una franja común de apertura y cierre. Los tickets nuevos consumen el plazo dentro de la franja de los días elegidos. Al cerrar, los minutos pendientes pasan a la próxima apertura. **Usar minutos naturales** restaura el cálculo continuo para tickets nuevos. Los avisos y escaladas siguen tomando como referencia el vencimiento guardado. En **Excepciones por fecha** se pueden agregar festivos, otros cierres completos y horarios especiales hasta 730 días por adelantado. Una fecha admite una sola excepción. Guardar un horario especial permite atender incluso en un día que el calendario semanal deja cerrado. El cambio se aplica a tickets nuevos. El modo de minutos naturales conserva las fechas guardadas para una futura reactivación del calendario.

El centro de operaciones cuenta los tickets abiertos o pendientes vencidos o a 30 minutos del vencimiento. En **Alertas SLA**, supervisión puede revisar **Próximas a vencer** y **Vencidas**, consultar el plazo y abrir el ticket. La lista presenta hasta 50 alertas activas por tipo. **Actualizar alertas** revisa la organización a petición y acepta una actualización por minuto. Los tickets resueltos o cerrados dejan de aparecer.

La migración registra el trabajo interno `garciloga-service360-sla-alerts` cada cinco minutos si `pg_cron` ya está instalado. El trabajo revisa hasta 200 alertas, 200 escalamientos y 200 automatizaciones por ejecución de organizaciones con licencia vigente. Cada ticket admite un registro para el aviso previo y otro para el vencimiento. Si se resuelve y se reabre, se conserva el historial y se reutiliza la alerta de la fase. La auditoría registra el plazo, el tipo y la hora de registro. Para detener la generación programada en una reversión, retirar ese trabajo de `pg_cron` y conservar la auditoría.

En **Escaladas**, una persona con permiso de configuración puede guardar una regla por departamento y prioridad. Elige un supervisor con licencia y una espera de 0 a 10.080 minutos naturales tras el vencimiento. El procesador toma el departamento y la prioridad vigentes del ticket abierto o pendiente y crea un escalamiento interno para ese supervisor. La responsabilidad de atención sigue en la asignación del ticket. Los casos asignados al supervisor que consulta la lista aparecen primero. El historial conserva un escalamiento por ticket, incluso después de una reapertura o un cambio de regla. Si quien debe revisarlo pierde el rol o la licencia, la regla deja de generar escalamientos hasta que se corrija.

En **Indicadores**, cada ticket con plazo fijo pertenece al tramo en que vence. Una auditoría de resolución al llegar ese instante, incluido el vencimiento exacto, cuenta como **Cumplido** si el ticket estaba resuelto o cerrado. Una resolución tardía, un ticket aún pendiente o una reapertura anterior al vencimiento que no se resolvió a tiempo cuentan como **Incumplido**. Las reaperturas posteriores al vencimiento conservan el resultado del indicador. Los tickets sin SLA o cuyo vencimiento aún no llega quedan fuera del denominador.

El porcentaje es `100 × cumplidos ÷ (cumplidos + incumplidos)`. Se muestra **Sin datos** cuando el denominador es cero. La comparativa usa las ventanas de 7, 30 o 90 días, conserva los filtros de marca y canal y expresa el cambio en puntos porcentuales. El historial y el CSV conservan cada porcentaje y sus recuentos.

### Automatizaciones de tickets

Con permiso de configuración, abre **Automatizaciones** y elige un evento en **Cuando**. Puedes usar la creación, la reapertura, el aviso a 30 minutos o menos o el vencimiento del SLA. Filtra por departamento o prioridad en **Si coincide**. En **Entonces**, elige cambiar la prioridad o solicitar revisión interna. **Previsualizar** cuenta los tickets abiertos o pendientes que coinciden con las condiciones. Para los eventos de SLA cuenta los que están en la fase elegida y todavía carecen de una ejecución para ese evento. La vista previa es de solo lectura. **Guardar borrador** conserva la regla inactiva hasta pulsar **Activar**. **Pausar** detiene ejecuciones nuevas y conserva el historial.

Cada evento aplica una regla activa. Primero se prefieren las reglas con departamento específico, luego las de prioridad específica y finalmente la regla que se creó antes. Cada creación y cada transición real de resuelto o cerrado a abierto o pendiente se registra una vez. La prioridad fijada al crear el ticket determina su SLA inicial. Una automatización al reabrir o por SLA conserva el vencimiento original. Cada ticket abierto o pendiente admite una ejecución en la fase de aviso y otra al vencimiento. Si una regla se activa con tickets que ya cumplen los filtros y el plazo, la siguiente revisión puede procesarlos. **Actualizar alertas** desde **Alertas SLA** también procesa estas reglas para la organización con el límite de frecuencia existente. La solicitud de revisión se registra en **Ejecuciones recientes** y en el historial de cambios del ticket, accesibles a supervisión. Para consultar un recordatorio generado por una regla de SLA, abre **Recordatorios pendientes**. Pulsa **Marcar como revisado** para retirarlo de la lista y registrar la confirmación. Los tickets resueltos o cerrados salen de la lista mientras mantienen su historial.

## Satisfacción del cliente

En **Mis solicitudes de Service 360°**, una cuenta verificada puede evaluar una solicitud vinculada y resuelta o cerrada. Se guarda una puntuación de 1 a 5 por ticket. Un reintento de la misma puntuación devuelve la confirmación existente. El portal vuelve a comprobar el acceso y el estado al enviar la evaluación.

En **Indicadores**, CSAT se calcula como `100 × evaluaciones de 4 o 5 ÷ evaluaciones enviadas`. La evaluación pertenece al período de su fecha de envío. Si el denominador es cero, aparece **Sin datos**. Los filtros usan la marca y el canal del ticket. El CSV incluye los porcentajes, denominadores y respuestas de 4 o 5 en ambas ventanas y en el historial diario. Supervisión accede a los agregados y la cuenta que evaluó puede consultar su propia puntuación. El expediente muestra el agregado de las evaluaciones de los tickets que siguen vinculados al cliente.

## Registro de llamadas

En **Llamadas** dentro de un ticket, un agente puede registrar dirección, resultado y duración. Las llamadas atendidas requieren duración en segundos. El registro del ticket guarda el identificador del actor y un evento de auditoría. Las llamadas manuales ofrecen trazabilidad de la atención registrada por el agente. Su creación no establece una comunicación telefónica.

### Integración de eventos de voz de Twilio

Crea un canal externo para la marca y pulsa **Destinar a telefonía** antes de usarlo. El mismo canal no admite respuestas de texto. Guarda la configuración de servidor como `SERVICE360_TWILIO_CONFIG`, un objeto cuyos identificadores de cuenta enlazan `accountSid`, `authToken`, `number` (E.164), `channelId`, `channelToken` y `callbackUrl`. La URL HTTPS termina en `/api/service-360/twilio/{cuenta}` y debe coincidir con la URL exacta que firma el proveedor.

El adaptador acepta notificaciones de estado final y crea un ticket de la marca y una llamada en una transacción. Usa una referencia derivada para deduplicar y conserva dirección, resultado y duración. El número remoto, la grabación y la transcripción quedan fuera del registro. Los casos con claves ausentes permanecen sin conexión. El sandbox de código se prueba con solicitudes firmadas sintéticas y una base PostgreSQL desechable.

Para revertir la conexión, revoca el canal o retira la cuenta de la configuración de servidor. Los tickets, las llamadas y la auditoría quedan disponibles según los permisos habituales.

## Calidad de atención

Desde un ticket resuelto o cerrado, una persona con permiso de supervisión registra una revisión con el Formulario v1. Los criterios tienen escala de 0 a 4 y pesan 40 % para Claridad, 40 % para Resolución y 20 % para Protocolo. El sistema guarda una revisión inalterable por ticket y versión del formulario, con la revisión del ticket que se evaluó y el evento de auditoría correspondiente. La puntuación queda disponible en el detalle para supervisión.

## Indicadores operativos

Los recuentos se calculan sobre todo el conjunto de tickets autorizado por RLS para la organización en el instante de lectura. Son cantidades, sin denominador. Los filtros de la bandeja no cambian este resumen.

| Indicador | Cálculo |
| --- | --- |
| Tickets pendientes | Ticket en estado abierto o pendiente |
| Sin asignar | Ticket abierto o pendiente con agente responsable vacío |
| Urgentes pendientes | Ticket abierto o pendiente y con prioridad urgente |
| Mis tickets pendientes | Ticket abierto o pendiente asignado a la persona que inició sesión |

### Primera respuesta y resolución

Supervisión y administración pueden abrir **Indicadores** desde la bandeja. El panel usa ventanas móviles de 7, 30 o 90 días de 24 horas, con inicio inclusivo y corte exclusivo en UTC. Cada tarjeta muestra su denominador. Cuando es cero, la media aparece como **Sin datos**. La consulta emplea los permisos de lectura del solicitante y devuelve únicamente agregados de su organización.

El **Período anterior** dura lo mismo que el actual y termina donde este empieza. Cada período usa los eventos observados antes de su propio corte. La **Variación en minutos** resta la media anterior de la actual y aparece como **Sin datos** si alguna muestra está vacía. **Marca** y **Canal** restringen ambos períodos por la marca del ticket y el canal de origen. La opción **Alta manual** incluye el TTR de esos tickets. Sus notas internas quedan fuera del FRT.

**Historial diario** divide el período actual desde su inicio en tramos consecutivos de 24 horas. El FRT se atribuye al tramo del primer contacto y el TTR al tramo del último evento de resolución del ticket. Las observaciones usan el mismo corte y los mismos filtros que la comparativa. Las gráficas y la tabla distinguen un tramo sin muestra de una medición de cero minutos. **Exportar CSV** descarga los dos períodos y la serie visible en UTC, con identificadores de filtro, minutos y denominadores. Una media ausente exporta una celda vacía.

- **FRT.** Se incluye cada conversación cuyo primer mensaje entrante se registró en la ventana. Se toma el primer envío de una respuesta humana confirmado por el canal y registrado en auditoría antes del corte. En el chat y formulario web, la confirmación se registra cuando la respuesta se sirve al visitante. El promedio en minutos incluye solo conversaciones con primer envío observado. El panel también muestra cuántas conversaciones iniciaron en el período. Los reintentos, los acuses posteriores, las notas internas y los tickets manuales sin mensajes de canal no añaden observaciones.
- **TTR.** Se incluyen los tickets con un evento de resolución auditado en la ventana. Para cada ticket se restan los instantes de apertura y de la última resolución registrada en ese período. El promedio en minutos divide la suma entre los tickets con ambos instantes válidos. Un cierre posterior a una resolución conserva la misma observación. Una reapertura conserva el evento histórico y una nueva resolución posterior dentro de la ventana reemplaza a la anterior.

### Contrato de indicadores históricos

Las definiciones siguientes también guían la instrumentación pendiente. Las futuras ventanas de calendario usarán intervalos semiabiertos en la zona de la organización. Cada resultado debe conservar ventana, filtros, tamaño de muestra y versión de la fórmula. Una media, índice o porcentaje con denominador cero se muestra como «sin datos». Los recuentos pueden ser cero cuando la instrumentación de esa población está disponible.

| Indicador | Población, fórmula y denominador |
| --- | --- |
| FRT | Conversaciones cuyo primer contacto del cliente ocurre en el período y tiene primera respuesta humana. Suma de minutos desde el contacto hasta esa respuesta dividida por conversaciones con respuesta observada. |
| ART | Turnos de cliente respondidos en el período. Un turno agrupa sus mensajes consecutivos hasta la siguiente respuesta humana. Suma de minutos desde el primer mensaje del turno hasta la respuesta dividida por turnos respondidos. |
| AHT | Interacciones completadas en el período con medición de trabajo. Suma de minutos activos de conversación, espera atendida y trabajo posterior dividida por interacciones medidas. Los intervalos solapados de una interacción se cuentan una vez. |
| TTR | Tickets resueltos en el período. Suma de minutos desde apertura hasta última resolución registrada dividida por tickets resueltos con ambos instantes. |
| FCR | Tickets resueltos cuya ventana de siete días de observación ya cerró. Porcentaje resuelto en la primera interacción sin reapertura ni nuevo contacto por la misma incidencia durante la ventana. Denominador: tickets resueltos observados durante la ventana completa. |
| CSAT | Porcentaje de respuestas válidas con 4 o 5 sobre 5. Denominador: respuestas válidas únicas de la encuesta CSAT recibidas en el período. |
| NPS | Porcentaje de respuestas válidas 9–10 menos porcentaje 0–6. Denominador común: respuestas válidas únicas 0–10 recibidas en el período. |
| CES | Suma de puntuaciones válidas de facilidad 1–7 dividida por respuestas válidas únicas. La escala va de 1, mucho esfuerzo, a 7, poco esfuerzo. |
| Cumplimiento SLA | Porcentaje de tickets con vencimiento de resolución en el período que estaban resueltos o cerrados al vencer, según auditoría. El denominador incluye cumplidos más incumplidos y cada ticket cuenta una vez. |
| Tasa de abandono | Porcentaje de entradas elegibles en una cola de atención síncrona que el cliente termina antes de la respuesta. Denominador: entradas en esa cola con resultado conocido, servidas o abandonadas. |
| Tasa de reapertura | Porcentaje de tickets resueltos de la cohorte con al menos una reapertura dentro de siete días. Denominador: tickets resueltos con los siete días de observación completos. |
| Conversaciones atendidas | Conversaciones distintas con al menos una respuesta humana saliente en el período. |
| Tickets resueltos | Tickets distintos con una transición a resuelto o cerrado en el período que finaliza su atención. |
| Tickets pendientes en el tiempo | Tickets en estado de trabajo abierto o pendiente al cierre de la ventana, reconstruidos a partir de los cambios registrados. |
| Productividad | Tickets distintos resueltos y atribuidos al agente que ejecutó la resolución divididos por sus horas disponibles para el servicio durante el período. |
| Ocupación | Minutos ocupados en atención y trabajo posterior divididos por minutos conectados y habilitados para recibir atención. Un minuto solapado del mismo agente se cuenta una vez. |
| Disponibilidad | Minutos habilitados para atender divididos por minutos programados de atención, descontando pausas y ausencias aprobadas de ambos conjuntos. |
| Carga de trabajo | Número de tickets abiertos o pendientes asignados al agente al cerrar la ventana. Cuando se muestre utilización de capacidad, se divide por el máximo simultáneo configurado. |
| Calidad de atención | Promedio de las puntuaciones finales de evaluaciones aprobadas. Cada formulario normaliza a 100 con suma de criterio normalizado por peso dividida por suma de pesos aplicables. Denominador del promedio: evaluaciones aprobadas. |
| Backlog | Tickets abiertos o pendientes al corte, incluidos los casos sin asignar. |
| Volumen por canal | Conversaciones distintas ingresadas en el período por el canal de inicio. Un cambio posterior de canal conserva el origen. |
| Coste por interacción | Suma de costes atribuibles registrados, en una moneda y ventana comunes, dividida por interacciones completadas con cobertura de costes suficiente según la política del reporte. |

Medir tiempos naturales por defecto. Las métricas dentro de horario laboral se publicarán como series explícitas que conservan el calendario aplicado a cada medición. Una conversación sin trazas de respuesta humana, una encuesta sin puntuación válida o una interacción sin cobertura de costes queda fuera del denominador correspondiente. Cada panel debe mostrar el tamaño de muestra.

## Simulador empresarial

La demostración usa memoria del navegador y un reloj fijo. Los filtros por marca y canal cambian tanto la lista como los indicadores. Al modificar un estado se recalculan los indicadores y «Restablecer simulación» recupera el escenario original.

| Indicador de la demostración | Fórmula |
| --- | --- |
| Pendientes | Número de tickets filtrados sin resolución |
| Resueltos | Número de tickets filtrados con un instante de resolución |
| Alertas SLA | Pendientes filtrados con plazo vencido o con hasta 30 minutos hasta el vencimiento |
| Primera respuesta | Suma de minutos entre apertura y primera respuesta dividida por los tickets filtrados con respuesta registrada |
| Tiempo de resolución | Suma de minutos entre apertura y resolución dividida por los tickets filtrados resueltos |

Cuando el denominador es cero, la vista muestra un guion. Estas fórmulas se aplican al simulador y no certifican los indicadores de producción.

## Lista de certificación

Ejecutar la certificación por revisión del PR y adjuntar el SHA comprobado.

- [ ] Ejecutar `npm run typecheck`, `npm run lint`, `npm run build` y `npm test`. Separar fallos reproducidos en `main` de regresiones del módulo.
- [ ] Validar la migración con `node scripts/service360-isolation-check.mjs`. El script usa PostgreSQL 17 en Docker sin red y revierte sus datos. Repetir el historial completo de migraciones en un proyecto Supabase de QA desechable.
- [ ] En QA, iniciar sesiones independientes de administrador, supervisor, agente y lector en la empresa A y un administrador en la empresa B. Comprobar listas, filtros, enlaces directos, notas, unidades, departamentos, asignaciones, recuentos y auditoría. Confirmar que la ruta queda fuera del alcance de una cuenta anónima, una licencia vencida y un asiento ausente.
- [ ] En QA, habilitar «Considerar ausencias aprobadas» en una empresa de prueba. Verificar la capacidad y la asignación durante una vacación, al inicio y al fin de un permiso parcial y tras su cancelación. Revisar que la misma persona en otra empresa conserve su disponibilidad y que el panel omita los datos de la solicitud.
- [ ] Con dos organizaciones de QA, comprobar los indicadores en períodos de 7, 30 y 90 días. Comparar los promedios, denominadores y variación con envíos confirmados y resoluciones, aplicar filtros por marca, canal y alta manual. Verificar el estado «Sin datos», la exclusión de respuestas posteriores al corte y el acceso de supervisión.
- [ ] Crear un SLA de resolución, abrir un ticket, modificar el SLA y comprobar que el vencimiento del ticket conserva la regla de ingreso. Cerrar, reabrir y confirmar el recuento de alertas.
- [ ] Verificar el porcentaje de cumplimiento con resoluciones antes, durante y después del vencimiento, tickets pendientes y reaperturas a ambos lados del corte. Contrastar el panel y el CSV en ambas ventanas.
- [ ] En QA, verificar la ejecución programada cada cinco minutos y la actualización manual de **Alertas SLA**. Confirmar un aviso por fase, exclusión al cerrar un ticket, historial tras reapertura y aislamiento entre empresas.
- [ ] Con Next.js en el puerto 3000 e instalado Playwright en `sandbox-runtime`, ejecutar `node scripts/service360-demo-browser-check.mjs`. `SERVICE360_CHROMIUM_PATH` permite usar un binario local. Verificar también las rutas autenticadas en web, tablet y Android con ambas apariencias.
- [ ] Validar el aislamiento entre canales, portal y expedientes después de integrar cada punto de entrada. Mantener credenciales de sandbox y producción separadas.
- [ ] Con cuentas de prueba de dos organizaciones, registrar el mismo correo en cada una, vincular un ticket, intentar modificar un expediente ajeno y comprobar que un lector no abre Clientes. Habilitar y revocar los recuentos en una sola organización y verificar el panel privado de Harkat.
- [ ] Para verificar el chat y el formulario en Chromium con PostgreSQL desechable, compilar Next.js con `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3031` y ejecutar `SERVICE360_WEB_BROWSER=1 SERVICE360_CHROMIUM_PATH=/usr/bin/chromium node scripts/service360-isolation-check.mjs`. La prueba usa el puerto local 3032 y el mismo RPC que producción. Repetir con el proyecto Supabase de QA antes de habilitar canales reales.
- [ ] En Resend QA, configurar un buzón por marca, enviar desde una dirección de prueba permitida, responder desde el ticket y comprobar que la réplica por alias vuelve al mismo hilo. Confirmar los acuses, el rebote y la idempotencia con tráfico de prueba.
- [ ] Validar consentimiento, exportación y eliminación autorizada, retención por jurisdicción, cifrado de contenido y acceso a grabaciones antes de usar datos de clientes.
- [ ] Reconciliar en Stripe Test las altas, cambios de cupo, renovaciones y bajas antes de vincular suscripciones reales.
- [ ] Verificar la procedencia de las recomendaciones de Nara, el acceso a la base de conocimiento de cada empresa y la aprobación humana antes de enviar respuestas.

## Plan de reversión

1. **Contención.** Para revertir solo la integración de Time Off en una empresa, seleccionar «Ignorar ausencias en la distribución» y guardar. Para detener una automatización de SLA, pulsar «Pausar» junto a la regla en «Automatizaciones». Se conserva el historial y las prioridades ya modificadas. Para contener todo el módulo, retirar el derecho `service_360` en la fuente comercial que lo concede y comprobar que la recomputación conserva su estado inactivo. Verificar con sesiones autorizadas previamente que el acceso a la ruta, las tablas y las operaciones de escritura queda denegado.
2. **Preservación.** Guardar evidencias y un respaldo verificado de las tablas afectadas con acceso restringido. Documentar organizaciones, ventana de impacto, revisión de aplicación y migración aplicada. Mantener los registros de auditoría durante el diagnóstico.
3. **Reversión de aplicación.** Si el código ya se publicó mediante un proceso autorizado, restaurar la revisión anterior según el procedimiento de despliegue de Garciloga. Mantener el esquema aditivo durante la reversión.
4. **Reversión de datos.** Si hay que retirar el esquema, preparar una migración específica con inventario de dependencias. Ensayar recuperación del respaldo y restauración de permisos en QA. Registrar la aprobación antes de ejecutar la retirada.
5. **Recuperación.** Rehabilitar primero en QA y comprobar licencias, lecturas, escrituras, ausencia de accesos cruzados y recuentos. Activar organizaciones de forma escalonada con aprobación del responsable.

## Fase omnicanal avanzada (rama `ccr-b8ac846e-ehcwpp`)

Esta fase añade lógica de dominio pura y probada. No cambia el esquema, no publica pantallas nuevas y no realiza llamadas, envíos ni cargos reales. Todas las funciones reciben datos ya limitados a una organización por RLS.

| Bloque | Entrega verificable | Archivo | Dependencia externa pendiente |
| --- | --- | --- | --- |
| 1. WhatsApp | El webhook acepta imagen, video, audio, nota de voz, documento, sticker, ubicación, respuestas interactivas y botones de plantilla. Los describe en el ticket con su ID de Meta. Ventana de 24 h y payload de plantillas aprobadas | `lib/service360/whatsapp.ts` | Descarga de medios a almacenamiento privado con token de Graph, envío de plantillas desde la cola, varios números por marca en QA |
| 2. Correo | Saneamiento HTML por lista blanca (sin scripts, eventos, formularios ni recursos remotos; solo imágenes `cid:`), CC/CCO, firma por agente y marca, detección de respuestas automáticas y rebotes | `lib/service360/content-safety.ts` | Envío de adjuntos y HTML desde la cola, buzones múltiples en QA, antivirus |
| 11. Archivos | Validación por tipo, extensión, firma binaria, tamaño (10 MiB) y doble extensión | `lib/service360/content-safety.ts` | Escaneo antivirus externo |
| 3. Telefonía | Horario semanal con zona horaria y cierres, IVR con TwiML escapado y aviso de grabación previo, selección de agente por departamento, idioma, habilidades, capacidad y tiempo inactivo, consentimiento de grabación, límites de costo y concurrencia, llamadas perdidas | `lib/service360/telephony.ts` | Endpoints de control de llamada, colas, transferencias, espera, grabación y transcripción con credenciales de sandbox de Twilio |
| 4. Widget | Validación de configuración, lista exacta de orígenes HTTPS, código de instalación escapado, color de texto con contraste, protección contra spam. `public/service360-widget.js` abre el canal web en ventana aparte | `lib/service360/widget.ts` | Persistencia de configuración y orígenes por canal y su panel; inserción en iframe requiere `frame-ancestors` por canal (la plataforma mantiene `'none'`) |
| 5. Proveedores | Registro de capacidades de 11 proveedores, estado por presencia de variables (`pending_adapter`, `not_configured`, `configured`; nunca «activo») y modo de salida por ventana | `lib/service360/providers.ts` | Adaptadores de Instagram, Messenger y Telegram |
| 6. Nara | Triaje local sin modelos externos: hechos, inferencias con evidencia (intención, sentimiento orientativo, idioma, riesgo de SLA, duplicados) y recomendaciones de prioridad, asignación, capacitación y respuesta, todas con aprobación. Resumen extractivo y causas recurrentes | `lib/nara/service360-triage.ts` | Integración en la vista del ticket y evaluación de campo |
| 8. Indicadores | FCR, reaperturas, abandono, productividad y calidad por agente, ocupación, costo por ticket, mapa de calor 7×24, tendencia y volumen por canal. Devuelven `null` con muestra cuando no hay evidencia suficiente | `lib/service360/advanced-metrics.ts` | Consultas SQL y paneles que las alimenten |
| 9. Comercial | Decisión de acceso por módulo, asiento, suspensión y consumo; resumen con avisos al 80 %. Sin precios | `lib/service360/licensing.ts` | Productos y precios aprobados en Stripe Test, tabla de licencias y panel |

Pruebas: `node --test tests/service360-omnichannel.test.mjs tests/service360-whatsapp-media.test.mjs` (13 casos).

Integrado en pantallas: «Análisis de Nara» en el detalle del ticket y «Operación detallada» (volumen por canal, resueltos por agente, mapa de calor UTC) en Indicadores. `lib/service360/whatsapp-media.ts` descarga multimedia solo desde hosts de Meta, con límite de 10 MiB, validación de firma binaria y SHA-256, y genera claves privadas por organización y ticket; falta conectarlo a un trabajo programado y al bucket privado con credenciales de QA.

### Variables de entorno (solo nombres)

`SERVICE360_WHATSAPP_CONFIG`, `SERVICE360_WHATSAPP_GRAPH_VERSION`, `SERVICE360_WHATSAPP_ACCESS_TOKEN`, `SERVICE360_RESEND_CONFIG`, `SERVICE360_RESEND_RECEIVING_KEY`, `SERVICE360_RESEND_SENDING_KEY`, `SERVICE360_TWILIO_CONFIG`. Reservadas para adaptadores futuros: `SERVICE360_TWILIO_SMS_CONFIG`, `SERVICE360_INSTAGRAM_CONFIG`, `SERVICE360_MESSENGER_CONFIG`, `SERVICE360_TELEGRAM_CONFIG`.

### Despliegue y reversión

Sin migraciones en esta fase. El cambio del webhook de WhatsApp solo amplía los tipos aceptados; para revertir, se revierte el commit y los mensajes ya recibidos conservan su texto. El lanzador del widget es un archivo estático independiente.

### Widget de chat (persistencia y panel)

Migración `20261204170000_service360_web_widget.sql`: tabla `service360_web_widgets` por canal de chat (texto, color, posición, bienvenida, activo) con RLS de lectura para `configure`, sin escritura directa y RPC `service360_save_widget` auditada en `service360_audit`. La descripción pública del canal incluye solo la apariencia de un widget activo. En **Configuración → Chat web y formularios**, cada chat activo muestra «Widget para tu sitio» y su «Código de instalación». La página pública muestra el mensaje de bienvenida. Prueba: `tests/sql/service360-web-widget.sql` (incluida en `node scripts/service360-sql-local.mjs`). Reversión: ver el encabezado de la migración. La inserción en iframe dentro del sitio del cliente con lista de dominios sigue pendiente; hoy el botón abre el chat en ventana aparte.

### Licencia (panel de solo lectura)

Migración `20261204171000_service360_license.sql`. Asientos, vigencia y suspensión siguen en el derecho comercial existente `service_360` (`organization_module_entitlements` y `organization_module_seats`). La nueva tabla `service360_plan_limits` solo guarda módulos y límites mensuales opcionales; únicamente `service_role` (proceso comercial) puede escribirla, de modo que una organización no puede ampliar sus propios límites. Sin fila, el plan es ilimitado y con todos los módulos (compatibilidad con los planes vigentes). No se almacenan precios. `service360_license_overview` exige permiso `configure` y calcula el consumo real del mes (tickets creados y minutos de llamadas registradas). La página `/service-360/<org>/license` muestra estado, asientos, módulos, consumo y aviso al 80 %. Prueba: `tests/sql/service360-license.sql`. Los límites se aplican con la migración `20261204172000_service360_license_enforcement.sql`: un trigger bloquea tickets nuevos y registros de llamada por encima del límite mensual (por cualquier vía), con bloqueo por organización para evitar excederlo en concurrencia. Los mensajes en tickets existentes nunca se bloquean. La bandeja muestra «Se alcanzó el límite mensual…» y la API de canales responde 429 con `Retry-After` para que el emisor conserve y reintente el evento. Prueba: `tests/sql/service360-license-enforcement.sql`. Pendiente: mapear el límite en los webhooks de WhatsApp, Resend y web, que hoy responden con reintento genérico, y conectar el alta de límites con productos de Stripe Test aprobados.

### Centro de notificaciones (bloque 7)

Migración `20261204173000_service360_notifications.sql`. Reutiliza `public.notify_in_app` y `user_inbox_notifications`, que respetan las preferencias de cada persona y deduplican. Avisa al agente o supervisor asignado (con acceso vigente y rol de atención) cuando le asignan un ticket y cuando llega un mensaje del cliente a su ticket, como máximo uno por ticket y hora. Los títulos no incluyen asunto ni contenido; el enlace abre el ticket bajo RLS. Prueba: `tests/sql/service360-notifications.sql`. Los recordatorios de SLA de las automatizaciones avisan a cada supervisor con acceso vigente (`20261204174000_service360_sla_notifications.sql`, prueba `tests/sql/service360-sla-notifications.sql`), un aviso por ticket y evento. Pendiente: títulos traducidos según el idioma de la persona, y el resto del bloque 7 (documentos, Prisma, evaluaciones, competencias).
