# Garciloga Service 360°

La operación de clientes contratantes empieza en `/service-360/[organizationId]`. El acceso se ofrece desde el equipo cuando la sesión tiene un derecho comercial vigente y un rol autorizado. El soporte de plataforma, Harkat interno, Comunicaciones y el webhook actual de Resend mantienen sus flujos. Se reutilizan organizaciones, membresías, sesiones y derechos comerciales. El espacio de Garciloga registrado como interno queda excluido del nuevo módulo.

## Alcance y dependencias

| Bloque | Entrega de esta fase | Dependencias y trabajo pendiente |
| --- | --- | --- |
| 1. Arquitectura | Organizaciones existentes, marcas y roles de atención gestionados localmente | Unidades, departamentos, equipos, sucursales, horarios, agentes externos y permisos personalizados |
| 2. Omnicanal | Pendiente | Identidades verificadas, cuentas por marca, adaptadores por proveedor, cola de entregas y credenciales de sandbox |
| 3. Tickets | Alta manual, prioridades, estados base, reapertura, cierre, notas internas, filtros, búsqueda por asunto e historial básico | Identidad del cliente, conversaciones, archivos, taxonomías, asignación, fusión, duplicados, escalamiento y tiempo real |
| 4. Distribución | Pendiente | Membresía operativa, equipos, habilidades, capacidad y señales de asistencia |
| 5. Customer 360° | Pendiente | Identidad y contratos de datos de Harkat autorizados por organización, sin lectura de CRM interno |
| 6. Analítica | Pendiente | Eventos de respuesta, atención, SLA, operación e instrumentos de satisfacción. Cada KPI requerirá fórmula, denominador, ventana y reglas de exclusión |
| 7. SLA y automatizaciones | Pendiente | Calendarios, eventos de ticket, versiones de reglas, cola idempotente y presupuesto de ejecución |
| 8. Nara IA | Guía pública de uso del flujo inicial | Base de conocimiento propia, interfaz autorizada de Nara, evaluación de evidencia y aprobación humana |
| 9. Calidad | Pendiente | Conversaciones, formularios versionados y contratos autorizados con Prisma y Evaluaciones 360° |
| 10. Workforce | Pendiente | Tiempo de operación, demanda y contratos con Time Tracking, Time Off y Presence Shield |
| 11. Formación | Pendiente | Calidad revisada, competencias y rutas existentes de Prisma. Conservar procedencia de la evidencia |
| 12. Portal | Pendiente | Identidad de cliente, membresía limitada al expediente, archivos privados, conocimiento publicado y marca |
| 13. Telefonía | Pendiente | Adaptador, proveedor autorizado, consentimiento, almacenamiento privado y transcripción |
| 14. Interfaz | Bandeja y administración inicial, diseño adaptable y textos en ES, EN, PT y FR | Resto de vistas, prueba visual de temas y dispositivos, entorno Android |
| 15. Seguridad | RLS por organización, permisos, FK compuestas y auditoría de cambios de estado y prioridad | Límites de solicitudes, retención, cifrado de contenido, privacidad por país y pruebas de canales, portal y grabaciones |
| 16. Comercial | Derecho existente como mecanismo de activación y asignación de asientos | Alta en catálogo comercial, capacidades licenciables y reconciliación de Stripe en ambiente de prueba |
| 17. Simulador | Pendiente | Entorno aislado de la operación, marcado persistente de datos ficticios |
| 18. Certificación | Guía de uso, prueba SQL aislada y reversión operativa inicial | Suite completa, fixtures de integración, QA multinavegador, Android y evidencia de sandbox |

## Operación inicial

- **Administración.** Un propietario o administrador de la organización con el derecho `service_360` vigente puede añadir marcas y dar a un miembro activo acceso de agente, supervisor o lectura. Si el derecho requiere asiento, el miembro también debe tenerlo asignado mediante el sistema comercial.
- **Supervisión.** Abre un ticket para revisar su estado, prioridad, notas y el historial de cambios. Los eventos se registran en la misma transacción que el cambio y excluyen el texto de los tickets y notas.
- **Agentes.** Abre la bandeja, usa «Crear ticket», o selecciona un caso para actualizar estado y prioridad y agregar una nota. Para reabrirlo, cambia su estado a «Abierto». Las notas son visibles para el personal autorizado de esa organización.
- **Nara.** La guía pública de esta fase describe únicamente el manejo de tickets. El flujo no envía conversaciones ni notas a Nara.

## Validación y reversión

1. Ejecutar pruebas de tipos, guía, integración de datos y compilación sobre la rama.
2. En QA, verificar la matriz con sesiones independientes de administrador, supervisor, agente, lector y organización ajena. Comprobar la expiración de licencia y la ausencia de acceso anónimo.
3. Antes de producción, verificar la activación de licencia, los casos de privacidad y el funcionamiento en web y Android.
4. Para detener el acceso en operación, revocar o expirar el derecho comercial `service_360` de las organizaciones activadas. Preservar tickets y auditoría durante el diagnóstico. Para una retirada de esquema se requiere respaldo verificado, control de dependencias y una migración de reversión revisada.
