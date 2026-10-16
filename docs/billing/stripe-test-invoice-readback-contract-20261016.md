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


## Ciclo siguiente · 16 octubre 2026 · lector remoto y Stripe Test (solo GET)

**Nuevo código en `workstream/billing-stripe`:**
- `lib/billing/stripe-test-renewal-fetch.ts`: orquestador asíncrono **de solo lectura** que exige un sobre de evento `invoice.paid` de TEST previamente validado con SDK, e invoca únicamente `invoices.retrieve(invoiceId,{expand:['payments','amount_paid_off_stripe']})`, `subscriptions.retrieve`, `subscriptionSchedules.retrieve` y `paymentIntents.retrieve`. Para ante referencias inexistentes, objetos Live, diferencias de ID, schedule ausente, pago incompleto o error del proveedor; no transforma fallos de Stripe en respuestas 200. Encadena el proyector `readbackStripeTestPaidRenewal` anterior; no autoriza grabaciones de contrato o recibo.
- `lib/billing/stripe-test-invoice-readback.ts`: ahora exige que `subscription.items.has_more===false`, `total_count===1`, `cancel_at_period_end===false`, `pending_update===null`; compara `subscription.items[0].current_period_start/end` con el periodo de servicio de la línea facturada, y rechaza ID de cliente nulo o identificadores `sub_`, `cus_`, `sub_sched_`, `pi_` o `price_` inválidos. Se añadieron regresiones a su suite.
- El readback real depende de SDK Stripe bajo versión API compatible. Usar `mode:'test'` en un gateway es solo una precondición defensiva; **no reemplaza autenticación ni valida criptográficamente el webhook**. NO se conectó el endpoint compartido.

**Pruebas realizadas de verdad:**
- Se materializaron en entorno local los dos módulos TypeScript **byte por byte** y se verificaron `git hash-object` coincidentes con GitHub: módulo `stripe-test-renewal-fetch.ts` SHA `05d79abaed82ea2db21c1cfe385c7af1201a8c8b`, proyector actualizado SHA `468097afd9e018b2f0572e2a22a6d9a6686b2e8b`.
- `node --experimental-strip-types --test tests/*.test.mjs` → **15/15 PASS** en pruebas locales de orquestación con cliente Stripe simulado y **ambos módulos reales**, usando un stub de tipo `VerifiedRenewalInvoice` para evitar dependencias ajenas. `tsc --noEmit --strict --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions` → **PASS**. GitHub contiene además **11 casos de prueba del nuevo orquestador** y regresiones de la paginación; estos archivos nuevos de prueba del repositorio **no son los mismos 15 tests de smoke locales**, por lo que no deben contarse como ejecutados.
- Motor PostgreSQL/PGlite y Stripe SDK npm siguen ausentes del contenedor; `npm view @electric-sql/pglite` volvió a dar `EAI_AGAIN`. No hubo SQL ejecutado, compilación integral, CI ni E2E.

**Lectura REAL de la cuenta Stripe TEST conectada, sin mutaciones:**
- Se identificó el contexto TEST (`livemode=false`) de la cuenta conectada, separado del contexto LIVE.
- `GET /v1/invoices?limit=5` → **3 facturas**; `GET /v1/subscriptions?limit=5` → **2 suscripciones**; `GET /v1/subscription_schedules?limit=5` → **0 schedules**. Las tres facturas tienen `billing_reason=subscription_create` (dos pagadas y una anulada); ninguna es una renovación `subscription_cycle`. De las dos suscripciones, una tiene `cancel_at_period_end=true`, por lo que no cumple el contrato de renovación estable.
- `GET /v1/invoices/{id}?expand[]=payments&expand[]=amount_paid_off_stripe` sobre una factura TEST pagada recuperó **ambos campos incluibles**, un `invoice_payment` `paid` enlazado a `payment_intent`, cliente y línea de suscripción, `amount_paid_off_stripe=0`, y `line.period` presente. **No se expusieron IDs, emails ni información de pago del cliente** en el reporte.
- Estas consultas solo validan el esquema real y accesibilidad de campos; no pueden certificar renovación 7→5 porque **no hay schedules ni factura de renovación**. Queda prohibido usar una factura `subscription_create` como evidencia de aplicación.
- La conexión reportó especificación `2026-09-30.preview` para herramientas de API. Validar la versión del SDK y cuenta del webhook en el siguiente ciclo; no asumir que son idénticas.

**Pendientes prioritarios:** ejecutar pruebas PostgreSQL desechables con locks/RLS, integrar verificación criptográfica SDK en endpoint controlado, y disponer de una programación y renovación de prueba creadas en un flujo QA autorizado (sin tocar Stripe LIVE, sin facturación comercial ni modificar infraestructura compartida desde Billing). Requiere coordinar contrato de identidad/capacidad futura con el propietario de Frente 1.

**Fuentes Stripe:** [Invoice object](https://docs.stripe.com/api/invoices/object), [Invoice Line](https://docs.stripe.com/api/invoice-line-item/object), [Subscription object](https://docs.stripe.com/api/subscriptions/object), [Invoice Payment](https://docs.stripe.com/api/invoice-payment/object).
