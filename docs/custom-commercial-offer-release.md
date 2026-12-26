# Contratación personalizada — condiciones de salida
Este PR implementa un flujo independiente de los precios públicos. No autoriza pagos reales ni demuestra que cada módulo comercial pueda entregarse.

## Bloqueos de liberación
- Compilar la rama actualizada con main. Ejecutar las pruebas de política, permisos y migraciones; confirmar el esquema en QA.
- Conciliar cada módulo del catálogo de marketing contra el permiso real y su comportamiento con un contrato custom_modular. No registrar como autorizados los módulos que solo tengan una etiqueta comercial. La organización estructural es el único tipo estructural aceptado por la tabla de releases. Harkat interno, Finanzas internas, Talent de contrato independiente y servicios por consumo no se convierten automáticamente en módulos por asiento.
- Validar todas las reglas de acceso heredadas, incluidas las concesiones gratuitas, los permisos directos por rol y la aplicación de límites de evaluaciones 360. No considerar un derecho derivado como prueba de que todas las rutas, RPC y RLS lo respetan.
- Registrar releases con evidencia revisada y titular verificado por el proceso de administración de base de datos. No hay filas de autorización sembradas por defecto.
- Comprobar alta de empresa inactiva, primer propietario, activación atómica, renovación, expiración, cancelación, reintento de webhook, reemisión de checkout vencido sin cobro, y deduplicación de CRM y correo. Verificar el tratamiento de pagos asíncronos, disputas, reembolsos y cobros fuera de orden antes de abrir el cobro.
- Las sesiones reservadas sin ID Stripe persistido requieren conciliación manual; no reemitir a partir de una fecha local ni de un resultado ambiguo. Una sesión vencida con pago pendiente o suscripción no es recuperable automáticamente.
- Verificar el producto Stripe, los impuestos, el endpoint firmado y las suscripciones recurrentes en el entorno correcto. No utilizar las ligas directas externas anteriores para este flujo.
- Validar restricciones y automatización de bienvenida, configuración de remitente y supresiones. La aceptación de Resend no demuestra entrega.
- Mantener `customOfferCheckoutReleased()` en false hasta completar y documentar la validación. Las variables de entorno no eliminan este interlock. Desplegar o habilitar cobros es una decisión explícita posterior.

## Recuperación
Harkat → Propuestas personalizadas → Consultar propuestas. Una oferta sin pedido o con sesión Stripe confirmada vencida y sin pago ni suscripción puede reemitirse. La nueva oferta es un borrador independiente; conserva los términos comerciales, exige certificación y nueva emisión. El registro anterior y su posible empresa reservada permanecen para auditoría. La liga anterior queda cancelada. No se genera un cobro durante esta operación.

## Stripe lifecycle webhook coverage

Before opening a chargeable session, the checkout implementation now requires a live, enabled Garciloga webhook endpoint explicitly subscribed to all custom-offer lifecycle events. Keep all existing subscriptions; add any missing `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.dispute.updated`, and `charge.dispute.closed` events. This preflight is read-only and fails closed if the Stripe credential cannot list webhook endpoints or no matching endpoint covers the complete required set. Validate signed delivery in an isolated Stripe test environment before live release. Do not remove the checkout release interlock or register production module releases based solely on rollback SQL fixtures.

## Isolated Stripe sandbox evidence

The pure verifier has separate live and sandbox entry points. The live entry point remains bound to the live Enterprise Modular product; sandbox evidence cannot satisfy it. To inspect a completed test-mode checkout without granting any database rights, execute `node scripts/custom-offer-stripe-sandbox.mjs /path/to/fixture.json` from an installed repository using a securely configured `STRIPE_SANDBOX_SECRET_KEY` (test-only). Never put credentials in fixture files or commit them.

The fixture must contain the exact frozen `offer`, `order`, `catalogKeys`, sandbox `productId` and actual test-mode `eventId` for the paid invoice. Use the same metadata and monthly or annual amounts as the negotiated quote; use a separate sandbox product, exclusive tax, automatic tax and a test checkout. The tool retrieves and checks the Stripe event, checkout, subscription, invoice, payment allocation, intent and charge, without any Stripe or Supabase writes. A passing result proves provider evidence compatibility, not signed HTTP webhook delivery or end-to-end activation. Those remaining integration checks require a separately configured QA endpoint and sandbox account. Never use this harness to authorize production releases or activate companies.
