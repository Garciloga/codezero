# Harkat · campañas de toda la audiencia con envío limitado por proveedor

## Cambio solicitado
El antiguo máximo de 100 destinatarios **por campaña** ya no es una restricción de producto. La UI ofrece "Todos los elegibles" y alternativas de 100, 250, 500, 1,000, 5,000 y 10,000. La selección se realiza sobre la audiencia por país, idioma, etapa y tipo de comunicación, con deduplicación y consentimiento.

El límite de seguridad de **10,000 contactos preparados por operación** no constituye una promesa de envío ilimitado. Para catálogos mayores se necesita paginación/segmentos adicionales. La consulta del CRM ya falla de forma segura si una fuente excede 10,000 registros.

## Cuotas del proveedor, sin cargos
El remitente de Harkat sigue siendo `isaac.garciloga@garciloga.com`. La cuenta Resend Free conectada reportó (10-nov-2026): 100 correos por día, 3,000 al mes y 10 solicitudes por segundo. Esas cuotas son del proveedor y **no se modifican** por esta PR. Aunque una campaña tenga 1,000 contactos, la entrega se distribuirá según las cuotas disponibles, siempre que el propietario haya programado explícitamente la campaña y habilitado por separado el motor de envío.

Esta PR **no habilita** HARKAT_BULK_QUEUE_ENABLED, HARKAT_BULK_SEND_ENABLED ni HARKAT_EMAIL_SENDING_APPROVED, no aumenta HARKAT_BULK_DAILY_LIMIT, no cambia de plan, no crea cargos, no envía correos.

## Seguridad y capacidad
- `recipient_count` pasa de un máximo de 100 a 10,000 en la base.
- `harkat_prepare_communication` conserva validación de email único, CRM canónico, estado/contrato, archivados, bajas, bloqueo, consentimiento y concordancia país/idioma.
- La preparación de series conserva el bloqueo transaccional y exclusión de correos ya congelados en campañas anteriores de la misma serie.
- `harkat_queue_communication` continúa exigiendo autorización del propietario, estado `prepared`, coincidencia exacta del total y programación dentro de 90 días.
- El worker mantiene su cupo diario máximo en 100 mensajes y reclama como máximo 10 por ejecución, sin reintentar automáticamente entregas inciertas.
- La pantalla de una campaña grande utiliza consultas `count: exact` para totales del outbox y muestra solo 40 filas de detalle, evitando consultas truncadas que parezcan resultados completos.

## QA / publicación
Migración aditiva `20261110215000_harkat_communications_full_audience.sql`; se validan funciones y permisos en QA antes de considerar producción. Preparación y programación deben probarse sin invocar al proveedor. El envío a cartera no queda activado por la publicación.
