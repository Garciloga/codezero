# Garciloga Service 360°

La operación de clientes contratantes empieza en `/service-360/[organizationId]`. El acceso se ofrece desde el equipo cuando la sesión tiene un derecho comercial vigente y un rol autorizado. El soporte de plataforma, Harkat interno, Comunicaciones y el webhook actual de Resend mantienen sus flujos. Se reutilizan organizaciones, membresías, sesiones y derechos comerciales. El espacio de Garciloga registrado como interno queda excluido del nuevo módulo.

## Alcance y dependencias

| Bloque | Entrega de esta fase | Dependencias y trabajo pendiente |
| --- | --- | --- |
| 1. Arquitectura | Organizaciones existentes, marcas, unidades de negocio, departamentos y roles de atención gestionados localmente | Equipos, sucursales, horarios, agentes externos y permisos personalizados |
| 2. Omnicanal | Pendiente | Identidades verificadas, cuentas por marca, adaptadores por proveedor, cola de entregas y credenciales de sandbox |
| 3. Tickets | Alta manual, prioridades, estados base, reapertura, cierre, notas internas, filtros, búsqueda por asunto e historial básico | Identidad del cliente, conversaciones, archivos, taxonomías, fusión, duplicados, escalamiento y tiempo real |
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

## Validación y reversión

1. Ejecutar pruebas de tipos, guía, integración de datos y compilación sobre la rama. La prueba local de aislamiento se ejecuta con `node scripts/service360-isolation-check.mjs` y usa Docker sin red. Con Next.js en el puerto 3000 e instalado Playwright en `sandbox-runtime`, ejecutar `node scripts/service360-demo-browser-check.mjs` para comprobar el simulador. `SERVICE360_CHROMIUM_PATH` permite usar un binario local.
2. En QA, verificar la matriz con sesiones independientes de administrador, supervisor, agente, lector y organización ajena. Comprobar la expiración de licencia y la ausencia de acceso anónimo.
3. Antes de producción, verificar la activación de licencia, los casos de privacidad y el funcionamiento en web y Android.
4. Para detener el acceso en operación, revocar o expirar el derecho comercial `service_360` de las organizaciones activadas. Preservar tickets y auditoría durante el diagnóstico. Para una retirada de esquema se requiere respaldo verificado, control de dependencias y una migración de reversión revisada.
