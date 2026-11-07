# Garciloga Enterprise Modular — Stripe Live, fase de catálogo (2026-11-06)

## Cambios realizados y verificados
- Stripe Live, cuenta existente Garciloga. Producto `prod_VZwf4aZhU93GD3`, **INACTIVO**, categorizado SaaS B2B (`txcd_10103001`).
- Siete precios anuales en MXN, con impuesto exclusivo, **INACTIVOS**: $240, $360, $480, $576, $696, $816 y $960 MXN por asiento/año, respectivamente.
- Correspondencia anual con catálogo propuesto ($20, $30, $40, $48, $58, $68, $80 MXN por mes equivalente); mínimo cinco asientos.
- Stripe Tax confirma una inscripción activa en México; el cálculo final de impuestos depende de dirección fiscal y configuración de Checkout.
- Los dos webhooks Live que existen pertenecen a los circuitos actuales, **no certifican la venta de Enterprise Modular**.
- No se crearon suscripciones, Checkout Sessions, enlaces de pago, cargos ni licencias.

## Bloqueos actuales (NO habilitar live checkout)
- El motor actual sigue siendo una **propuesta** y `proposalModuleDetails(...).readyToSell === false` para los seis módulos.
- Harkat Commercial, Finance Pro y Nara Copilot no están inventariados como derechos comerciales para clientes.
- Workforce Pro incluye rutas o funcionalidades todavía planificadas.
- No existe un proceso live firmado de invoice.paid -> verificación del importe, tenant, SKU y asiento -> persistencia idempotente -> concesión transaccional de licencias -> conciliación/reversión.
- No existe persistencia comercial Enterprise Modular en Supabase producción ni migración que la habilite.
- Se necesita conservar contratos anteriores, impedir doble cargo, permitir cancelación/impagos/renovaciones y verificar factura e IVA.

## Condiciones de liberación
1. Aprobar contrato comercial, IVA, facturación, alcance exacto y disponibilidad de módulos.
2. Implementar esquema de órdenes/recibos/suscripciones Enterprise Live con RLS explícita y servicio de reconciliation + audit.
3. Confirmar firma del webhook, pago en Stripe Live y verificaciones de cantidad/precio, sin desbloquear en return_url.
4. Implementar activación por tenant/módulo solo después de invoice.paid confirmado, reversión en cancelación/impago y reconciliación por cron.
5. Cumplir guard de seguridad sin rutas de prueba/bypass y aprobar todas las variables de activación.
6. Solo entonces cambiar el código de salida segura y activar precios + producto en Stripe Live antes de abrir Checkout.

**Prohibición:** no habilitar cobros a ciegas con links, Payment Links o toggles. No tocar flujos comerciales Legacy, Starter, Pro ni Talent.
