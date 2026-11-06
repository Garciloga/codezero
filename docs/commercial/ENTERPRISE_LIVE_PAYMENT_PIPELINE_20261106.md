# Enterprise Modular Stripe Live — ledger y flujo diferido

**Fecha:** 2026-11-06. **Estado:** implementado detrás de un bloqueo irreversible por variables; las ventas permanecen DESACTIVADAS.

## Rutas preparadas
- POST `/api/enterprise-modular/live-checkout` disponible solo tras `enterpriseLiveCheckoutGate()`, origen confiable, administrador de empresa autenticado, consentimiento, rate limit y tarifa exacta del catálogo.
- Sesión Stripe Live anual en MXN, IVA excluido, Stripe Tax habilitado, facturación fiscal y pago iniciado exclusivamente por el cliente. Sin promociones ni descuentos automáticos.
- Orden persistida e idempotente en Supabase por `organization_id,request_key` antes de crear la sesión. Una empresa no puede acumular dos compras/contratos simultáneos.
- Procesador conectado al webhook existente **firmado**, pero no ejecutado hasta liberar controles. Valida invoice.paid releyendo la factura y suscripción Stripe, precio, empresa, usuario, importe, impuestos, periodicidad y período.
- RPC con autorización solo service_role, atómica e idempotente para registrar la factura pagada. Recibos inmutables y RLS para consultas administrativas.

## NO entregado todavía
- Una correspondencia aprobada entre los 7 SKUs y el acceso real a módulos empresariales (Harkat, Finance, Nara y partes de Workforce/People & Growth no están certificadas).
- La activación y revocación de derechos en `organization_module_entitlements` en respuesta a una factura pagada. **Ningún cobro debe ofrecerse hasta completar este paso.**
- Políticas completas de renovación, asiento extra y migración de contratos legacy. No se cobra automáticamente una segunda suscripción.
- El catálogo real de Stripe sigue con **producto y siete precios INACTIVOS**; todas las variables Live deben permanecer apagadas.

Esta migración es aditiva y no cambia el comportamiento comercial anterior. No permite que un usuario cree órdenes, facturas o recibos usando Supabase directamente. La app no concede acceso por una redirección de éxito. E2E generales no bloquean despliegue de código inactivo; la comprobación de las garantías de cobro/entrega sí bloquea cobrar dinero.
