# Garciloga · descuentos autorizados por el propietario · entrega de integración

## Alcance implementado

- Nuevas suscripciones empresariales de 5 o más seats: el servidor toma la autorización de la tabla `p0_discount_grants`, comprueba el cupón Stripe Test, reserva atómicamente el uso con `request_id` y aplica un cupón `duration=once` únicamente a la primera factura del Checkout. Si Stripe falla, libera la reserva. El webhook firmado solo captura el uso tras verificar el pago, la suscripción, el orden empresarial y el propietario de la solicitud.
- Vista previa por cantidad de empleados en `/api/p0/discount-preview`, sin revelar cupones ni conceder permisos; el cálculo se hace en centavos sobre el precio del servidor. La pantalla de contratación muestra el estimado cuando el sandbox está habilitado.
- Upgrade Starter→Pro: la cotización de prueba conserva la cifra de Stripe y muestra **por separado** una referencia matemática del descuento aprobado para Pro. `appliedToStripe:false`; **no** modifica facturación ni suscripciones.
- Se conservan descuentos por usuario/equipo y autorizaciones exclusivamente creadas o revocadas por el owner desde `/admin/p0-discounts` en sandbox.

## Seguridad y límites del lanzamiento

- **No se han activado descuentos Live.** `workspaceSandboxEnabled` + `GARCILOGA_P0_DISCOUNT_CHECKOUT=1` + `sk_test_` son obligatorios para la aplicación de cupones de nuevas suscripciones por seats.
- Una concesión no es autorización del cliente para cobrar; el usuario debe confirmar la compra.
- **Ampliaciones de seats de una suscripción existente no reciben aún descuento real.** Su flujo existente utiliza `subscriptions.update` con `proration_behavior=always_invoice` y `payment_behavior=pending_if_incomplete`. Las líneas de prorrateo de Stripe no son descontables automáticamente. No cambiar esa operación hasta diseñar y probar un ajuste de factura explícito, calculado sobre la **diferencia** de precio y acotado a una sola operación.
- **Cambios Starter→Pro aún son solo cotizaciones de prueba.** No existe una acción de upgrade con descuento y cobro en este paquete.
- No se aplicaron migraciones nuevas, no se cambiaron precios, no se alteraron suscripciones ni se configuró Stripe Live.

## Puertas pendientes antes de activar Live

1. Diseñar concesión con propósito de operación (`first_purchase`, `add_seats`, `plan_upgrade`) para evitar el consumo de un mismo descuento fuera del alcance autorizado. Migración versionada, auditoría y revocación.
2. Diseñar ajuste de factura prorrateado, conservando crédito por tiempo no usado y descontando exclusivamente el importe incremental autorizado. Ejecutar vista previa y comprobación de `invoice.paid` en Stripe Test; validar que el descuento no se extiende a la renovación.
3. Atar solicitud y redención de upgrade/seat change a un idempotency key y a un identificador de factura verificable, con autorización por organización/usuario y reserva transaccional. La RPC actual solo admite IDs `cs_(test|live)_`.
4. Verificar tests Node/TypeScript/Next build, RLS real, concurrencia, el Webhook firmado, fallos de pago y doble entrega.
5. Habilitar sección de Administración en producción **solo después** de validar los límites y el modelo de aprobación del owner. Habilitar Stripe Live por flag independiente y hacer despliegue con verificación/rollback.

**No marcar los descuentos de ampliaciones ni upgrades como habilitados hasta que estas puertas estén cerradas.**

## Archivos editados

- `app/api/stripe/seats/route.ts`
- `app/api/stripe/webhook/route.ts`
- `app/api/p0/discount-preview/route.ts`
- `app/api/p0/upgrade-preview/route.ts`
- `app/teams/seats/purchase.tsx`
- `app/p0/upgrade/upgrade-quote-client.tsx`
- `tests/p0-owner-seat-upgrade-discounts.test.mjs`
