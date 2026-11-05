# Time Off → Nómina | Constancia documental final del propietario

Estado: PR #584 en borrador; implementado y verificado en Supabase QA, no fusionado a producción.

## Límite operativo

Este frente prepara **datos documentales de clasificación**, no nómina pagable. No dispone de un proveedor de nómina configurado, no contacta servicios externos, no calcula salarios, impuestos o aportaciones y no crea exportaciones ni órdenes de pago.

La constancia del propietario acredita únicamente que revisó la evidencia clasificada que Garciloga conserva. **No equivale a una firma electrónica legal ni autoriza pagos o deducciones.**

## Cadena de revisión

1. Time Off registra ausencia y conciliación de asistencia con comprobante inmutable.
2. RR. HH. valida la evidencia; se prepara un paquete SHA-256, sin importes.
3. Otra persona revisa el paquete documental.
4. Una persona administradora clasifica cada comprobante con código interno, categoría exacta de permiso y jurisdicción de origen.
5. Una persona independiente valida la clasificación.
6. El propietario activo de **esa empresa**, distinto de quien preparó el paquete y quien asignó conceptos, registra su constancia documental final.

## Protección de datos e integridad

Nueva tabla: leave_payroll_transfer_attestations. Registros append-only con tenant_id, packet_id, actor, motivo, clave idempotente, snapshot JSONB y SHA-256. RLS activado y acceso directo denegado a usuarios públicos/autenticados; service_role sólo puede leer directamente y los cambios se hacen con procedimientos que verifican actor y tenant.

Antes de registrar, PostgreSQL comprueba: dueño activo, separación de preparador/mapper, documento revisado por dos personas, clasificación completa, periodos de nómina vigentes, hash original correcto, origen actual de los fichajes, categoría/jurisdicción sin cambios y ausencia de bloqueos por periodos cerrados. Un intento idéntico no genera duplicados.

El snapshot normalizado contiene identificadores internos, número de empleado, turno, comprobante, código interno de clasificación, categoría, jurisdicción y minutos de evidencia de presencia/ausencia. **No contiene salario, nómina pagable, importes, moneda, ISR ni IMSS.**

Si cambia la fuente, la lectura retorna STALE_OR_UNVERIFIED y no incluye documento para transmisión. Una constancia inmutable no puede reutilizarse para aprobar una nueva versión del paquete.

## APIs

- POST /api/v1/leave/payroll/packets/:id/transfer/attest: motivo 12–2000 caracteres, organizationId e idempotencyKey UUID. Sólo propietario activo de la empresa.
- GET /api/v1/leave/payroll/packets/:id/transfer?organizationId=uuid: propietario consulta estado e integridad vigente. Si la fuente cambió, no entrega payload.

Ambas rutas retornan payrollAuthorized=false, exportAuthorized=false y transferExecuted=false. No hay ruta de exportación a terceros.

Interfaz: Asistencia → Ausencias → Administración → Paquetes → Clasificación verificada → Constancia del propietario.

## Pruebas realizadas y pendientes

La migración 20261109093900 se ejecutó primero dentro de BEGIN/ROLLBACK y después se aplicó en garciloga-qa. El script supabase/tests/leave_payroll_transfer_owner_attestation.sql pasó en PostgreSQL QA: permiso de propietario, no propietario rechazado, mapper/propietario autoautorizado rechazado, idempotencia, hash SHA-256, snapshot tipado, mutación bloqueada y fuente posterior obsoleta.

Se repitieron las regresiones SQL de conceptos, devoluciones, revisión de RR. HH. y paquetes, todas PASS; las transacciones no dejaron fixtures. Los tests de contrato en Node están escritos, pero sin ejecución real certificada.

Se intentó comprobar la compilación con una preview del proyecto de práctica en Vercel. Quedó READY, pero su registro muestra npm build ejecutando node build-site.mjs, no Next.js, por lo que **no acredita TypeScript ni build de la plataforma**.

La rama no tiene un entorno preview comprobado y aislado para la aplicación principal. No se hizo deploy comercial.

## Para integrar un proveedor real

Falta seleccionar el proveedor real, esquema de empleados, autenticación oficial, conceptos válidos del proveedor, jurisdicciones, interpretación de horas pagables, cálculos legales y regla explícita de autorización económica independiente. Stripe de cobro de suscripciones no es un proveedor de nómina.

Al implementar el adaptador deberá:
- operarse sólo con credenciales del servidor y entorno QA separado;
- usar una autorización final económica distinta de la constancia documental;
- validar el estado vigente del snapshot justo antes del envío;
- enviar de forma idempotente y auditar respuesta/error/reintento con identificador del proveedor;
- no entregar información de más ni inferir importes de minutos documentados.

No se debe conectar una API real ni transmitir datos de empleados antes de seleccionar y verificar el proveedor y su ambiente de pruebas.
