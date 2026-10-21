# Facturación, precios y FinOps · 21 de octubre de 2026

El libro financiero interno y el control de proveedores pasan de borradores aislados a una implementación integrada. La interfaz está en `/internal/finance`, `/internal/finance/planning` y `/internal/finance/finops`, con acceso Owner o Finanzas autorizado, cuenta activa y sin sesión de soporte. `GARCILOGA_FINANCE_ENABLED=1` activa únicamente Finanzas; no habilita el resto del centro interno.

## Entregado

- Libro de ingresos/egresos manuales: centavos exactos, IVA y retenciones calculados con enteros, clave de solicitud, RPC transaccional, auditoría obligatoria y rechazo de claves reutilizadas con datos distintos.
- Cuentas por cobrar/pagar: creación y pagos parciales con bloqueo de fila, validación de saldo, fecha, autor y solicitud. El pago de una obligación genérica sólo actualiza saldo; no se presume un asiento contable de efectivo.
- FinOps: servicios propuestos/activos/suspendidos/cancelados, entidad titular, aprobación, moneda MXN/USD, FX documentado, recurrencia mensual/trimestral/anual/única/consumo, vencimiento conocido y portal HTTPS.
- Proyecciones 30/60/90 y equivalentes mensual/anual diferenciados del efectivo. Propuestas no generan deuda. Monedas sin FX y fechas desconocidas muestran datos faltantes.
- Avisos al consultar por vencimiento en ventanas 30/14/7/1 días y vencidos; identificadores deterministas sin envío de correos ni programaciones nuevas.
- Factura documentada de contrato activo → obligación; pago manual confirmado → saldo liquidado y egreso vinculado. Idempotencia, folio único y registro inmutable del proveedor/entidad/importe/FX. El archivo se referencia mediante folio o ubicación; no se implementa carga de comprobantes en esta entrega.
- Historial de contratos en auditoría, control de versión para ediciones concurrentes, exportación CSV con protección de fórmulas y portales externos que no alteran el estado de pago.
- Checkout valida el precio real en Stripe, moneda, periodicidad y monto mensual configurado. Rechaza contexto de soporte, cuentas eliminadas, error de Auth y cuerpos grandes. Enterprise conserva contacto.
- Activación de plan comprueba sesión, cliente, usuario, suscripción y Price ID obtenido del servidor. Webhook utiliza claim/finish atómicos existentes en PostgreSQL y responde con reintento cuando hay una reclamación en curso. La programación del Tutor usa clave idempotente; no se habilita Tutor ni se crean productos o precios.

## Validación

TypeScript, pruebas de lógica y rutas con proveedores simulados, PostgreSQL PGlite y QA alojado. El script `scripts/finance-finops-qa.sql` valida contrato→factura→pago→egreso, replay, conflictos, permisos, RLS y auditoría, con rollback completo. Los fixtures locales y QA no son cobros de clientes ni certificación Stripe HTTP.

Antes del despliegue productivo deben aplicarse en orden las migraciones `20261021130000_finance_base.sql`, `20261021131000_finance_finops.sql`, `20261021132000_finance_obligations_v2.sql`. La base es aditiva y no reemplaza los RPC anteriores de QA; los endpoints nuevos usan nombres v2. Los claims Stripe ya deben existir (comprobados en producción).

## Límites que permanecen

CFDI/PAC no está configurado ni certificado; este libro no emite CFDI ni sustituye la contabilidad fiscal. No se cambian tarifas, Price IDs, impuestos cobrados, suscripciones o cobros Live. Anual sigue pendiente de tarifa aprobada; fundador descartado. BILL-SEAT-01 conserva su ejecución financiera apagada hasta Stripe Test. Permanecen pendientes la conciliación de transacciones/comisiones/payouts/reembolsos de Stripe, pruebas de compra/cancelación/fallo firmadas, carga de comprobantes, envíos de alertas y aceptación humana/Android. No se pagan proveedores automáticamente ni se contratan servicios. No se modifica el NO-GO de #76.

## Reversión

Desactivar `GARCILOGA_FINANCE_ENABLED` (y mantener apagado el flag general si no estaba habilitado) oculta el módulo y bloquea sus APIs. Revertir el commit de aplicación si fuese necesario; conservar tablas y auditoría para no perder registros. No ejecutar DROP ni borrar datos financieros para revertir. Las migraciones aditivas no se revierten automáticamente. La validación final de Vercel y los vínculos de despliegue se registran en el roadmap de Notion tras consultar el SHA exacto y el alias productivo.
