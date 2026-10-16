# Stripe TEST · contrato de lectura segura de facturas de renovación

**Frente propietario:** Billing (Frente 4). **Estado:** BORRADOR de código puro validado localmente, NO conectado al webhook compartido, NO desplegado, NO aprobado para cobros ni Stripe Live. Rama `workstream/billing-stripe`.

## Cadena permitida

1. El backend recibe el **cuerpo raw** del webhook y usa `stripe.webhooks.constructEvent` con el secreto TEST. La puerta `lib/billing/stripe-test-signed-event.ts` solo acepta un `invoice.paid` de TEST y devuelve el ID de factura **sin acreditar todavía su pago**.
2. Con permisos backend vuelve a **recuperar de Stripe** Invoice, Subscription, SubscriptionSchedule, InvoicePayment y PaymentIntent. No usar `event.data.object`, datos del navegador, metadata declarada por el usuario ni snapshots recibidos por frontend para autorizar.
3. `lib/billing/stripe-test-invoice-readback.ts` proyecta los objetos del proveedor en un contrato comprobable **sin escribir**. Requiere `Invoice.parent.subscription_details.subscription`, Invoice `customer`, `subscription.latest_invoice`, `subscription.schedule`, `schedule.subscription` y `schedule.customer` coherentes. Exige invoice `billing_reason=subscription_cycle`, `status=paid` y `collection_method=charge_automatically`, sin créditos, descuentos, prorrateos ni saldos externos.
4. El **periodo correcto es el de la línea de factura** (`lines.data[0].period`), no `invoice.period_start/end`, que pueden corresponder al periodo de asociación de items anterior. Se exige **una sola línea de suscripción, no prorrateada**; `parent.type=subscription_item_details`, `pricing.type=price_details`, el Price ID y cantidad deben concordar con la suscripción, líneas completas (`has_more=false`, `total_count=1`).
5. Una sola `InvoicePayment` recuperada de Stripe, `status=paid`, debe vincularse a la factura y al PaymentIntent `succeeded` recuperado, con mismo cliente, MXN e importe realmente recibido. **`amount_paid_off_stripe` debe estar explícitamente presente y ser 0**; es un campo *includable* que puede no venir en la respuesta ordinaria. Si Stripe no lo entrega, la lectura **falla cerrada**. Los impuestos agregados deben cuadrar con subtotal y total; se rechazan saldos, ajustes y cobros parciales.
6. Finalmente `verifyStripeTestRenewalReceipt` compara con **intención real de Billing**, plan, precio aprobado, asientos comprados y **fecha efectiva exacta**. Devuelve un **comando de intención sin efectos**, no escribe PostgreSQL ni aplica Stripe.

### Requisitos para integración futura

- El propietario del webhook compartido debe corregir/coordinar la semántica de respuesta HTTP de eventos `processing`, deduplicación CAS y reintentos. Este frente **no ha editado** `app/api/stripe/webhook/route.ts`.
- El adaptador real debe decidir la versión API Stripe y su configuración de recuperación, incluida la expansión/inclusión de `invoice.payments` y `amount_paid_off_stripe`, y probar contra Stripe TEST con firma criptográfica real. Si faltan campos, no saltar verificaciones para conseguir un test verde.
- Exigir ownership de `organization_id`, `company_seat_orders` y `intent` mediante RPC interno autorizado; no confiar en un TypeScript DTO como capacidad criptográfica. El evento validado es una evidencia para la reconsulta, no una autorización final.
- Solo después de pruebas PostgreSQL desechable con RLS, locks y recibos, integrar la conciliación del contrato pagado y la factura mexicana/CFDI según reglas aprobadas. No habilitar producción, Stripe Live, QA compartida, cobros ni `main` sin autorización.

## Pruebas ejecutadas en el ciclo

Comando local: `node --experimental-strip-types --test tests/*.test.mjs` dentro de copia aislada de tres suites y sus módulos: **46/46 PASS, 0 fallos**. `tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions lib/billing/*.ts`: **PASS**. Se comprobó que el módulo y test nuevos corresponden **byte a byte a los blobs de GitHub**.

Limitaciones: estos tests usan objetos Stripe **sintéticos** y una simulación del verificador de firma anterior; **NO** prueban SDK Stripe real, proveedor Test, PaymentIntent real, red, PCI, PostgreSQL ni E2E. PGlite no instalado, npm `EAI_AGAIN registry.npmjs.org`; sin `psql` o `postgres` disponible.

## Referencias oficiales consultadas

- [Stripe Invoice object](https://docs.stripe.com/api/invoices/object)
- [Stripe Invoice Line Item object](https://docs.stripe.com/api/invoice-line-item/object)
- [Stripe Invoice Payment object](https://docs.stripe.com/api/invoice-payment/object)
- [Stripe Subscription Schedule object](https://docs.stripe.com/api/subscription_schedules/object)

**Siguiente paso:** backend autorizado que reobtenga estos cinco objetos en Stripe Test y transmita evidencia validada al módulo sin conceder escritura; posteriormente pruebas de webhook firmado y PostgreSQL.
