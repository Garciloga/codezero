# Garciloga Service 360°

La operación de clientes contratantes empieza en `/service-360/[organizationId]`. El acceso se ofrece desde el equipo cuando la sesión tiene un derecho comercial vigente y un rol autorizado. El soporte de plataforma, Harkat interno, Comunicaciones y el webhook actual de Resend mantienen sus flujos. Se reutilizan organizaciones, membresías, sesiones y derechos comerciales. El espacio de Garciloga registrado como interno queda excluido del nuevo módulo.

## Alcance y dependencias

| Bloque | Entrega de esta fase | Dependencias y trabajo pendiente |
| --- | --- | --- |
| 1. Arquitectura | Organizaciones existentes, marcas, unidades de negocio, departamentos y roles de atención gestionados localmente | Equipos, sucursales, horarios, agentes externos y permisos personalizados |
| 2. Omnicanal | API externa bidireccional por marca, canal e hilo. Credencial revocable, deduplicación, cuota, historial y cola de respuestas con confirmación | Identidades verificadas, adaptadores por proveedor, recibos de entrega al destinatario y credenciales de sandbox |
| 3. Tickets | Alta manual, prioridades, estados base, reapertura, cierre, notas internas, filtros, búsqueda por asunto e historial básico | Identidad del cliente, archivos, taxonomías, fusión, duplicados, escalamiento y tiempo real |
| 4. Distribución | Asignación, transferencia y devolución a la cola desde el ticket por supervisores autorizados | Turnos, reglas de habilidades, capacidad, señales de asistencia y enrutamiento automático |
| 5. Customer 360° | Pendiente | Identidad y contratos de datos de Harkat autorizados por organización, sin lectura de CRM interno |
| 6. Analítica | Recuentos operativos de backlog, urgentes pendientes, pendientes sin asignar y pendientes propios | Eventos de respuesta, atención, SLA, operación e instrumentos de satisfacción. Cada KPI requerirá fórmula, denominador, ventana y reglas de exclusión |
| 7. SLA y automatizaciones | Plazo de resolución por prioridad, auditoría de reglas y alertas en el centro de operaciones | Calendarios laborales, otras dimensiones, envío de alertas, escalamiento y constructor de automatizaciones |
| 8. Nara IA | Guía pública de uso del flujo inicial | Base de conocimiento propia, interfaz autorizada de Nara, evaluación de evidencia y aprobación humana |
| 9. Calidad | Pendiente | Conversaciones, formularios versionados y contratos autorizados con Prisma y Evaluaciones 360° |
| 10. Workforce | Pendiente | Tiempo de operación, demanda y contratos con Time Tracking, Time Off y Presence Shield |
| 11. Formación | Pendiente | Calidad revisada, competencias y rutas existentes de Prisma. Conservar procedencia de la evidencia |
| 12. Portal | Pendiente | Identidad de cliente, membresía limitada al expediente, archivos privados, conocimiento publicado y marca |
| 13. Telefonía | Pendiente | Adaptador, proveedor autorizado, consentimiento, almacenamiento privado y transcripción |
| 14. Interfaz | Centro de operaciones, bandeja y administración inicial, diseño adaptable y textos en ES, EN, PT y FR | Resto de vistas, prueba visual de temas y dispositivos, entorno Android |
| 15. Seguridad | RLS por organización, permisos, FK compuestas, auditoría y límite de escritura de tickets y notas por actor y empresa | Límites de canales externos, retención, cifrado de contenido, privacidad por país y pruebas de canales, portal y grabaciones |
| 16. Comercial | Derecho existente como mecanismo de activación y asignación de asientos | Alta en catálogo comercial, capacidades licenciables y reconciliación de Stripe en ambiente de prueba |
| 17. Simulador | Una empresa ficticia con tres marcas, cinco departamentos, veinte agentes, tres supervisores, diez canales, evaluaciones, alertas SLA y recomendaciones de Nara simuladas | Interacciones locales en `/service-360/demo`, sin dependencias de identidad, datos ni proveedores de la operación |
| 18. Certificación | Guía de uso, prueba SQL aislada y reversión operativa inicial | Suite completa, fixtures de integración, QA multinavegador, Android y evidencia de sandbox |

## Operación inicial

- **Administración.** Un propietario o administrador de la organización con el derecho `service_360` vigente puede añadir marcas, unidades de negocio y departamentos, y dar a un miembro activo acceso de agente, supervisor o lectura. Si el derecho requiere asiento, el miembro también debe tenerlo asignado mediante el sistema comercial.
- **Supervisión.** Abre un ticket para revisar su estado, prioridad, notas y el historial de cambios. Usa «Guardar asignación» para transferirlo a un agente elegible o devolverlo a la cola con «Sin asignar». Los eventos se registran en la misma transacción que el cambio y excluyen el texto de los tickets y notas.
- **Agentes.** Abre la bandeja, usa «Crear ticket», selecciona la marca y el departamento cuando se conozcan, o selecciona un caso para actualizar estado y prioridad y agregar una nota. Para reabrirlo, cambia su estado a «Abierto». Las notas son visibles para el personal autorizado de esa organización.
- **Nara.** La guía pública de esta fase describe únicamente el manejo de tickets. El flujo no envía conversaciones ni notas a Nara.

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


## SLA de resolución

La administración fija o retira un plazo por prioridad desde «Configuración». El ticket congela su vencimiento al abrirse, usando minutos naturales y la regla vigente en ese momento. Cambiar la prioridad del ticket conserva su vencimiento. Editar o retirar una regla afecta únicamente a altas futuras. Una reapertura recupera la obligación de resolver el mismo ticket con su vencimiento original. Los tickets sin regla de origen quedan sin vencimiento.

El centro de operaciones cuenta como alertas los casos abiertos o pendientes vencidos o a 30 minutos del vencimiento. El plazo individual aparece en el detalle del ticket. No se envían alertas ni se escalan casos automáticamente en esta fase.

## Indicadores operativos

Los recuentos se calculan sobre todo el conjunto de tickets autorizado por RLS para la organización en el instante de lectura. Son cantidades, sin denominador. Los filtros de la bandeja no cambian este resumen.

| Indicador | Cálculo |
| --- | --- |
| Tickets pendientes | Ticket en estado abierto o pendiente |
| Sin asignar | Ticket abierto o pendiente con agente responsable vacío |
| Urgentes pendientes | Ticket abierto o pendiente y con prioridad urgente |
| Mis tickets pendientes | Ticket abierto o pendiente asignado a la persona que inició sesión |

### Contrato de indicadores históricos

Las definiciones siguientes guían la instrumentación pendiente. Los períodos se evalúan como intervalos semiabiertos en la zona de la organización. Cada resultado debe conservar ventana, filtros, tamaño de muestra y versión de la fórmula. Una media, índice o porcentaje con denominador cero se muestra como «sin datos». Los recuentos pueden ser cero cuando la instrumentación de esa población está disponible.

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
| Cumplimiento SLA | Obligaciones con vencimiento o resultado final en el período y resultado conocido. Porcentaje cumplido dentro del plazo según su calendario y política registrados. Denominador: obligaciones cumplidas o incumplidas evaluadas. |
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
- [ ] Crear un SLA de resolución, abrir un ticket, modificar el SLA y comprobar que el vencimiento del ticket conserva la regla de ingreso. Cerrar, reabrir y confirmar el recuento de alertas.
- [ ] Con Next.js en el puerto 3000 e instalado Playwright en `sandbox-runtime`, ejecutar `node scripts/service360-demo-browser-check.mjs`. `SERVICE360_CHROMIUM_PATH` permite usar un binario local. Verificar también las rutas autenticadas en web, tablet y Android con ambas apariencias.
- [ ] Validar el aislamiento entre canales, portal y expedientes después de integrar cada punto de entrada. Mantener credenciales de sandbox y producción separadas.
- [ ] Validar consentimiento, exportación y eliminación autorizada, retención por jurisdicción, cifrado de contenido y acceso a grabaciones antes de usar datos de clientes.
- [ ] Reconciliar en Stripe Test las altas, cambios de cupo, renovaciones y bajas antes de vincular suscripciones reales.
- [ ] Verificar la procedencia de las recomendaciones de Nara, el acceso a la base de conocimiento de cada empresa y la aprobación humana antes de enviar respuestas.

## Plan de reversión

1. **Contención.** Retirar el derecho `service_360` en la fuente comercial que lo concede y comprobar que la recomputación conserva su estado inactivo. Verificar con sesiones autorizadas previamente que el acceso a la ruta, las tablas y las operaciones de escritura queda denegado.
2. **Preservación.** Guardar evidencias y un respaldo verificado de las tablas afectadas con acceso restringido. Documentar organizaciones, ventana de impacto, revisión de aplicación y migración aplicada. Mantener los registros de auditoría durante el diagnóstico.
3. **Reversión de aplicación.** Si el código ya se publicó mediante un proceso autorizado, restaurar la revisión anterior según el procedimiento de despliegue de Garciloga. Mantener el esquema aditivo durante la reversión.
4. **Reversión de datos.** Si hay que retirar el esquema, preparar una migración específica con inventario de dependencias. Ensayar recuperación del respaldo y restauración de permisos en QA. Registrar la aprobación antes de ejecutar la retirada.
5. **Recuperación.** Rehabilitar primero en QA y comprobar licencias, lecturas, escrituras, ausencia de accesos cruzados y recuentos. Activar organizaciones de forma escalonada con aprobación del responsable.
