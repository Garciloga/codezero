# Garciloga Time Off — Paquetes documentales para nómina V1

**Estado: PR #584 (DRAFT), Supabase QA. No está fusionado ni desplegado en producción.**

## Propósito y límites

El flujo prepara un documento auditable para que **dos personas administradoras distintas** revisen las evidencias que Time Off y Clock-in ya generan. Esto **NO** es un archivo de nómina pagable, ni autoriza transferencias, salarios, descuentos, horas pagables, ISR/IMSS ni exportaciones a proveedores. Se conservan los fichajes originales y las tarjetas calculadas sin cambios.

No se utiliza tt_payroll_exports ni ninguna API de pago. La integración con un proveedor real exige un contrato separado y las reglas jurídicas/contables de cada país y empresa.

## Flujo de una empresa

1. RR. HH. registra un comprobante de conciliación de un turno con ausencia parcial aprobada, revisa la evidencia y prepara un borrador no monetario (migraciones 923, 928–931).
2. Una persona administradora selecciona un periodo de nómina OPEN/IN_REVIEW y entre 1–50 borradores vigentes, correspondientes a ese periodo y su sucursal. La función SQL comprueba los periodos cerrados, el origen de la evidencia, los comprobantes obsoletos, las tarjetas ya aprobadas y que el borrador no esté en otro paquete activo.
3. Se crea un paquete inmutable: manifest JSONB canónico ordenado por identificador; digest **SHA-256** calculado en PostgreSQL; ítems con FKs compuestas por tenant. Los duplicados de la misma operación retornan el paquete anterior.
4. **Otra persona administradora** verifica el paquete y decide ACKNOWLEDGE_FOR_PAYROLL_REVIEW (revisión documental) o RETURN_FOR_REWORK (devolver para corregir). La primera persona no puede revisar su propio paquete.
5. Si un paquete fue devuelto, puede crearse una nueva versión sin borrar el historial. Si otro está pendiente o documentado como revisado, la misma evidencia no se empaqueta otra vez.
6. Cada consulta revalida fuentes, fecha y sucursal de nómina, última captura de comprobantes, periodo cerrado y tarjetas aprobadas. Un paquete previamente reconocido puede pasar a STALE; **no existe envío automático**.

## Tablas y seguridad

- leave_payroll_packets: paquete y manifest + SHA-256, period_id, preparador, idempotencia, packet_sequence monótona.
- leave_payroll_packet_items: documentos y sus relaciones con el paquete.
- leave_payroll_packet_reviews: una revisión inmutable por paquete, actor distinto del preparador, motivo obligatorio.

Todas están con RLS activado y sin políticas para anon/authenticated; service_role puede leer, pero no hacer INSERT/UPDATE/DELETE directos. La única vía de creación/revisión usa funciones SECURITY DEFINER con search_path vacío, autorización de miembro admin/owner activo y validación SQL de tenant.

Estas estructuras no incluyen moneda, importes, deducciones ni conceptos salariales. Las huellas SHA-256 permiten detectar alteraciones del manifest, pero **no son firmas electrónicas con identidad criptográfica de un firmante**.

## Endpoints

- GET /api/v1/leave/payroll/periods?organizationId=uuid — periodos abiertos de la organización.
- GET /api/v1/leave/payroll/handoff?organizationId=uuid — borradores y estado de vigencia.
- GET /api/v1/leave/payroll/packets?organizationId=uuid — historial de paquetes, segunda revisión, estado documental; incluye payrollAuthorized=false.
- POST /api/v1/leave/payroll/packets — organizationId, periodId, draftIds[], idempotencyKey UUID. Máximo 50 borradores.
- POST /api/v1/leave/payroll/packets/:id/review — organizationId, decision, reason 10–2000 caracteres e idempotencyKey UUID.

Panel: Garciloga → Asistencia → Ausencias → Administración RR. HH. → Paquetes con doble revisión.

## QA verificado en PostgreSQL (transacciones BEGIN/ROLLBACK)

Archivo: supabase/tests/leave_payroll_evidence_packets.sql.

- Captura de turno con ausencia parcial y autorización previa de RR. HH.
- Construcción de manifest SHA-256; verificación del periodo correspondiente.
- Reintento idempotente; rechazo de empaquetado duplicado mientras el original está pendiente o reconocido.
- Rechazo de auto-revisión y de supervisor sin permiso.
- Devolución para corregir; segunda emisión posterior; reconocimiento por otra persona admin.
- Orden de última versión por packet_sequence incluso con fechas idénticas dentro de una sola transacción.
- Rechazo de segunda revisión sobre fuente modificada; detección de caducidad posterior al reconocimiento.
- Denegación entre empresas y de asociación con un periodo de nómina de fechas incorrectas.
- Escrituras directas y mutación del historial denegadas.
- Cero escrituras a tt_payroll_exports o tt_calculated_timecards; sin fixtures persistidos.

El archivo tests/leave-payroll-packets-contract.test.mjs contiene pruebas estáticas del contrato, pero aún no hay evidencia de ejecución de Node/test ni compilación Next.js.

## Pendientes para habilitar clientes

- Compilar Next.js y ejecutar typecheck y pruebas Node; GitHub Actions sigue sin evidencia de ejecución satisfactoria.
- Preview Vercel aislado de producción y sesiones autenticadas de empleados, supervisores, HR admin y segunda persona administradora de otra empresa.
- Mapeo de empleados y conceptos según proveedor real de nómina y jurisdicción.
- Firma/autoridad legal del pago, protección contra exportaciones duplicadas por proveedor, reversos contables y cierre fiscal de periodo.
- No se enviarán ni calcularán pagos desde este módulo sin una integración separada y validada. E2E no es un bloqueo automático, pero la integridad, compilación y permisos sí deben verificarse antes de desplegar.

## Inspección obligatoria en la interfaz administrativa

El revisor abre el detalle del paquete mediante GET /api/v1/leave/payroll/packets/:id?organizationId=uuid, con autenticación de administrador de la empresa y comprobación del tenant. Recibe el manifiesto original inmutable y su SHA-256. La interfaz muestra por comprobante el empleado, turno, reconciliación, huella de origen y minutos de turno, presencia y ausencia; sólo después de mostrar los detalles habilita los controles de segunda revisión. El backend vuelve a verificar autorización, huella y vigencia al registrar la decisión. Esta inspección **no equivale a una firma electrónica ni a una autorización de pago**.
