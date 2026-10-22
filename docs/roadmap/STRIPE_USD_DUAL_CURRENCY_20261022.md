# Stripe MXN/USD · preparación controlada · 22 de octubre de 2026

Estado: **código en PR DRAFT, sin activar USD en producción y sin nuevos precios ni cargos**. Al crear este documento la cuenta Stripe conectada es solo `livemode:true`; **no existe Stripe Test autorizado**.

## Alcance de esta rama
- Planes individuales Starter y Pro en Checkout: mantiene MXN como moneda predeterminada. USD solo aparece cuando el servidor tiene una cotización aprobada exacta para el plan y periodo.
- `lib/billing-interval.ts`: moneda cerrada MXN/USD, ID de precio y centavos USD por plan/intervalo; bandera `GARCILOGA_STRIPE_USD_ENABLED=1` apagada por defecto. Evita conversión dinámica sin aprobación.
- `app/api/stripe/checkout/route.ts`: valida origen, consentimiento, plan, intervalo, precio recuperado del proveedor, `currency`, recurrencia y `unit_amount`. No lee precios del cliente; se mantiene el paso habitual de suscripción y webhooks.
- Mapa de precios del webhook contempla USD únicamente si sus variables aprobadas están activas. El acceso sigue condicionado a eventos firmados/verificados.

## Variables a definir por separado en Stripe Test, después de aprobar montos
`GARCILOGA_STRIPE_USD_ENABLED=1` y, para cada plan y periodicidad que se ofrezca:
- `STRIPE_STARTER_USD_PRICE_ID`, `STRIPE_STARTER_USD_CENTS`;
- `STRIPE_PRO_USD_PRICE_ID`, `STRIPE_PRO_USD_CENTS`;
- `STRIPE_STARTER_USD_ANNUAL_PRICE_ID`, `STRIPE_STARTER_USD_ANNUAL_CENTS`;
- `STRIPE_PRO_USD_ANNUAL_PRICE_ID`, `STRIPE_PRO_USD_ANNUAL_CENTS`.

IDs válidos deben pertenecer al mismo entorno Stripe que la clave; importes son enteros en centavos estadounidenses, min 50, y deben coincidir exactamente con `stripe.prices.retrieve`. Nunca publicar claves secretas, ni completar estos valores inventando tipo de cambio o precio. Se exige aceptación explícita de importes USD, IVA, condiciones de renovación y CFDI antes de habilitar USD.

## Todavía falta por programar / probar
- Checkout USD equivalente en cuentas empresariales por asientos, complementos (incluido Mis oportunidades, cuyo ledger/reserva actual es exclusivamente MXN), facturación y portales para cambios de moneda en suscripciones existentes. No se cambia de moneda una suscripción existente silenciosamente.
- Separación contable USD/MXN: FX de referencia, fecha/fuente, settlement, comisiones, impuestos y CFDI. No usar el importe MXN como si fuese USD.
- Revisión de impuestos visualizados antes de consentir, política de IVA y datos fiscales en flujos USD.
- Pruebas con Stripe Test: compra, pago fallido, factura pagada, renovaciones, duplicados, reembolso, idempotencia, webhooks firmados, plan/moneda alterados, E2E por rol y QA móvil.
- Ejecutar `node --test tests/billing-interval.test.mjs`, build y typecheck en entorno aislado; documentar SHA y resultados antes de integrar. Esta rama **no afirma pruebas ejecutadas ni GO de producción**.

Referencia: FIN-BILL-USD-01 en [roadmap Notion](https://app.notion.com/p/40152732bf948165b6a4c5ae5f7ad4ab).
