# Garciloga Service 360°

La operación de clientes contratantes empieza en `/service-360/[organizationId]`. El acceso se ofrece desde el equipo cuando la sesión tiene un derecho comercial vigente y un rol autorizado. El soporte de plataforma, Harkat interno, Comunicaciones y el webhook actual de Resend mantienen sus flujos. Se reutilizan organizaciones, membresías, sesiones y derechos comerciales. El espacio de Garciloga registrado como interno queda excluido del nuevo módulo.

## Alcance y dependencias

| Bloque | Entrega de esta fase | Dependencias y trabajo pendiente |
| --- | --- | --- |
| 1. Arquitectura | Organizaciones existentes, marcas y roles de atención gestionados localmente | Unidades, departamentos, equipos, sucursales, horarios, agentes externos y permisos personalizados |
| 2. Omnicanal | Pendiente | Identidades verificadas, cuentas por marca, adaptadores por proveedor, cola de entregas y credenciales de sandbox |
| 3. Tickets | Alta manual, prioridades, estados base, reapertura, cierre, notas internas, filtros, búsqueda por asunto e historial básico | Identidad del cliente, conversaciones, archivos, taxonomías, fusión, duplicados, escalamiento y tiempo real |
| 4. Distribución | Asignación, transferencia y devolución a la cola desde el ticket por supervisores autorizados | Turnos, reglas de habilidades, capacidad, señales de asistencia y enrutamiento automático |
| 5. Customer 360° | Pendiente | Identidad y contratos de datos de Harkat autorizados por organización, sin lectura de CRM interno |
| 6. Analítica | Recuentos operativos de backlog, urgentes pendientes, pendientes sin asignar y pendientes propios | Eventos de respuesta, atención, SLA, operación e instrumentos de satisfacción. Cada KPI requerirá fórmula, denominador, ventana y reglas de exclusión |
| 7. SLA y automatizaciones | Pendiente | Calendarios, eventos de ticket, versiones de reglas, cola idempotente y presupuesto de ejecución |
| 8. Nara IA | Guía pública de uso del flujo inicial | Base de conocimiento propia, interfaz autorizada de Nara, evaluación de evidencia y aprobación humana |
| 9. Calidad | Pendiente | Conversaciones, formularios versionados y contratos autorizados con Prisma y Evaluaciones 360° |
| 10. Workforce | Pendiente | Tiempo de operación, demanda y contratos con Time Tracking, Time Off y Presence Shield |
| 11. Formación | Pendiente | Calidad revisada, competencias y rutas existentes de Prisma. Conservar procedencia de la evidencia |
| 12. Portal | Pendiente | Identidad de cliente, membresía limitada al expediente, archivos privados, conocimiento publicado y marca |
| 13. Telefonía | Pendiente | Adaptador, proveedor autorizado, consentimiento, almacenamiento privado y transcripción |
| 14. Interfaz | Centro de operaciones, bandeja y administración inicial, diseño adaptable y textos en ES, EN, PT y FR | Resto de vistas, prueba visual de temas y dispositivos, entorno Android |
| 15. Seguridad | RLS por organización, permisos, FK compuestas y auditoría de cambios de estado, prioridad y asignación | Límites de solicitudes, retención, cifrado de contenido, privacidad por país y pruebas de canales, portal y grabaciones |
| 16. Comercial | Derecho existente como mecanismo de activación y asignación de asientos | Alta en catálogo comercial, capacidades licenciables y reconciliación de Stripe en ambiente de prueba |
| 17. Simulador | Una empresa ficticia con tres marcas, cinco departamentos, veinte agentes, tres supervisores, diez canales, evaluaciones, alertas SLA y recomendaciones de Nara simuladas | Interacciones locales en `/service-360/demo`, sin dependencias de identidad, datos ni proveedores de la operación |
| 18. Certificación | Guía de uso, prueba SQL aislada y reversión operativa inicial | Suite completa, fixtures de integración, QA multinavegador, Android y evidencia de sandbox |

## Operación inicial

- **Administración.** Un propietario o administrador de la organización con el derecho `service_360` vigente puede añadir marcas y dar a un miembro activo acceso de agente, supervisor o lectura. Si el derecho requiere asiento, el miembro también debe tenerlo asignado mediante el sistema comercial.
- **Supervisión.** Abre un ticket para revisar su estado, prioridad, notas y el historial de cambios. Usa «Guardar asignación» para transferirlo a un agente elegible o devolverlo a la cola con «Sin asignar». Los eventos se registran en la misma transacción que el cambio y excluyen el texto de los tickets y notas.
- **Agentes.** Abre la bandeja, usa «Crear ticket», o selecciona un caso para actualizar estado y prioridad y agregar una nota. Para reabrirlo, cambia su estado a «Abierto». Las notas son visibles para el personal autorizado de esa organización.
- **Nara.** La guía pública de esta fase describe únicamente el manejo de tickets. El flujo no envía conversaciones ni notas a Nara.

## Indicadores operativos

Los recuentos se calculan sobre todo el conjunto de tickets autorizado por RLS para la organización en el instante de lectura. Son cantidades, sin denominador. Los filtros de la bandeja no cambian este resumen.

| Indicador | Cálculo |
| --- | --- |
| Tickets pendientes | Ticket en estado abierto o pendiente |
| Sin asignar | Ticket abierto o pendiente con agente responsable vacío |
| Urgentes pendientes | Ticket abierto o pendiente y con prioridad urgente |
| Mis tickets pendientes | Ticket abierto o pendiente asignado a la persona que inició sesión |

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
