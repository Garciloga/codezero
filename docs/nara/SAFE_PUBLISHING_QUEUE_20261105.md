# Nara Copilot — cola de publicación segura (fase 1)
**Estado:** núcleo lógico aislado, NO conectado a endpoints, cron, Buffer, Metricool ni producción.

## Regla de autorización
El propietario debe aprobar explícitamente cada revisión final, red social, cuenta destino y horario. Revisar el contenido invalida la aprobación anterior. Ningún worker puede ejecutar trabajos `draft`, `pending_approval` o `reconcile`.

## Estados
`draft → pending_approval → approved → scheduled → dispatching → published`.
En errores inequívocamente anteriores al envío, o después de comprobar remotamente que no se publicó: `dispatching/reconcile → retry_wait → scheduled`; límite de 3 intentos. Respuesta incierta: `dispatching → reconcile`, sin reenvío automático.

## Integración requerida antes de habilitar
1. Crear tablas con RLS para queue_jobs, audit_events y provider_receipts; separar workspace/owner; inmutabilidad del comprobante y eventos. Añadir índice único parcial sobre (workspace, channel, account, content_hash) para trabajos activos. La función pura hasDuplicate es solo señal UX, no sustituye la restricción transaccional.
2. Implementar SHA-256 sobre texto normalizado, versión de medios, idioma, red y destino; persistir la revisión exacta aprobada. No compartir tokens con el navegador ni registrarlos en logs.
3. Crear endpoints de servidor para borrador, actualización, solicitud de aprobación, aprobación/denegación del propietario, programación, revocación, inspección y auditoría. Verificar sesión, rol y workspace en servidor.
4. Implementar worker con locking transaccional (SKIP LOCKED o compare-and-swap), lease durable y fencing token. No inferir que un lease vencido implica envío fallido.
5. Adaptadores de Buffer y Metricool: descubrir si permiten claves idempotentes reales; si no, reconciliar por ID remoto/consulta de posts antes de cualquier reintento. Al reservar en un proveedor, comprobar si la reserva ya existe. Elegir un solo proveedor por publicación y nunca transmitir el mismo job a ambos.
6. Guardar recibos: ID de publicación, ID de proveedor, red, fecha confirmada, URL pública cuando exista, timestamps de consulta y log de respuesta saneado. No marcar `published` solo por respuesta de programación; usar confirmación de publicación real.
7. Conciliar posts existentes en Buffer y Metricool antes de migrar planificación; NO duplicar el post de LinkedIn ya programado.
8. Implementar alertas y dashboard: pendientes, aprobados, programados, en conciliación, publicados, fallidos, recibos; distinguir `programado` de `publicado`.

## Pruebas
`node --experimental-strip-types --test tests/nara-safe-publishing-queue.test.mjs`

QA adicional antes de producción: carreras concurrentes, redelivery, aprobación revocada, cambios de horario, DST America/Mexico_City, proveedor caído, timeout ambiguo, cruce de tenants, permisos, pruebas de integración y comprobantes reales. E2E no es bloqueo automático, pero autorización y aislamiento sí lo son.

**Seguridad operacional:** este PR NO activa publicación automática ni cambia tareas vigentes de Buffer/Metricool. Requiere una fase posterior para integraciones, migración, activación y verificación.
