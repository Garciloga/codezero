# Enterprise Modular — Fase 28: pago Stripe TEST auténtico y orden de entrega de webhooks

**PR #595 DRAFT**, rama `integration/enterprise-modular-main-20261105`. Fecha: 5–6 nov 2026. **Solo QA.**

## Riesgos encontrados y correcciones

1. **Stripe puede emitir `invoice.paid` si una factura fue marcada pagada fuera de Stripe.** Desde API Basil (2025-03-31), `invoice.paid_out_of_band` ya no está en el objeto moderno; `invoice.payments` representa pagos parciales y los aplicados fuera de Stripe. Una comprobación anterior trataba `paid_out_of_band` como opcional, potencialmente aceptando pagos manuales como cobros reales. Referencia: https://docs.stripe.com/changelog/basil/2025-03-31/add-support-for-multiple-partial-payments-on-invoices
2. **Ahora se exige evidencia del propio Stripe Test:** `lib/enterprise-qa-stripe-invoice-collection-policy.ts` valida exactamente una asignación no truncada de factura asociada a un PaymentIntent `pi_...` de Stripe Test, estado `paid`, importe completo en MXN y un PaymentIntent consultado con GET, `status=succeeded`, mismo identificador, importe recibido suficiente y `livemode=false`. Si `amount_paid_off_stripe` existe y es distinto de cero, o cualquier asignación falta/no coincide, se rechaza. De forma intencional no se reconocen en QA pagos parciales, saldo de cliente, créditos ni pagos manuales; no es una restricción de producto Live.
3. **La consulta `stripe.invoices.retrieve(notified.id,{expand:['payments']})` y `stripe.paymentIntents.retrieve(piId)` es de solo lectura**; no permite `pay`, `capture`, `confirm` ni cambios de suscripción. El webhook de renovación independiente permanece desactivado en QA hasta su activación explícita; no se han pagado facturas.
4. **Orden de webhooks:** si Stripe envía `invoice.paid` del nuevo ciclo al webhook inicial ANTES de que el webhook independiente guarde su evidencia firmada, el original ya no lo confirma silenciosamente. Exige el ledger independiente para el invoice/tenant/quote/revision/subscription/request/seats exactos; de otro modo produce un error reintentable. Nunca reescribe la factura inicial.
5. **Pruebas:** `tests/enterprise-modular-qa-stripe-invoice-collection.test.mjs` examina evidencia íntegra, out-of-band, múltiple/truncada, otras empresas, importes menores, PaymentIntent sin éxito y Live. Extendidas las pruebas de coexistencia de webhooks. Ambas se ejecutan con el runner offline.

## Pendientes para habilitar y certificar

- Confirmar compilación final **por SHA exacto**; pruebas unitarias/TypeScript/READY no son pagos E2E.
- Revisar la estructura real de `invoice.payments` con una factura de un test customer propio de QA: Stripe puede evolucionar sus SDK. Si el API no da una asignación íntegra, el flujo falla cerrado, no infiere pagos.
- Probar eventos Stripe TEST firmados con una empresa sintética y suscripciones de anualidad pagada, aumento real TEST y renovación posterior (idealmente mediante Stripe Test Clock, sin Live), con entrega repetida y fuera de orden.
- Revisar SQL RLS y replay/concurrencia bajo cuentas QA; los registros de renovación posteriores continúan con **0 filas** hasta ese ensayo.
- Conciliar PR #595 con `main`, que diverge sustancialmente. No fusionar encima de módulos recientes sin reconstruir los cambios.

**Estado de cobro:** ningún pago, cambio de seat, licencia real, Stripe Live o producción en esta fase. Los flags siguen OFF.
