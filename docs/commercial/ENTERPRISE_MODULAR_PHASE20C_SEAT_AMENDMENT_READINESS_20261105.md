# Enterprise Modular · Fase 20C — control de aumentos y reducciones de licencias TEST

**Fecha:** 2026-11-05 · PR #595 (DRAFT) · Rama `integration/enterprise-modular-main-20261105`.

## Desarrollo realizado

- El simulador de licencias ya no acepta un mero comprobante previo. Consulta `enterprise_modular_test_paid_terms` de Supabase **QA**, donde una anualidad inmutable fue registrada después de la factura Stripe TEST firmada, y exige que `paid_through` cubra el final del período anual actual de la suscripción consultada en Stripe.
- La consulta queda asociada exactamente con organización, cotización, revisión, Checkout, suscripción, precio y seats, rechazando evidencias ajenas o antiguas. Se conserva la validación de `receipt` pagado existente, y el servidor falla cerrado cuando la tabla no está disponible.
- La política pura `requireVerifiedTestSeatAmendmentTerm` impide simular cambios cuando el período venció, la suscripción no está `active`, se programó cancelación o no hay anualidad pagada verificada.
- La política `reviewEnterpriseSeatChangeReadiness` explicita: aumento después de factura de prorrateo verificada, reducción al finalizar el período, consentimiento del cliente, aprobación de Dirección, reconciliación de contrato histórico y cotización actual del proveedor. Rechaza planes adulterados. La cifra devuelta por Stripe es una **estimación**, no una autorización de cobro.
- La API TEST devuelve HTTP 409 cuando falta evidencia del período pagado actual. La interfaz empresarial explica que el cambio necesita consentimiento, autorización y conciliación, sin dar a entender que el cambio ya ocurrió.
- `tests/enterprise-modular-seat-amendment-readiness.test.mjs` incluye controles de cambios 5→9, 9→5, no-op, pagos anteriores, cancelación, montos inválidos, falsificación de aprobación, aislamiento de organización y ausencia de mutaciones Live. Integrado en el runner `scripts/enterprise-modular-offline-check.mjs` para prescindir de GitHub Actions.

## Fuera del alcance de esta fase

- No se registró una **solicitud persistida** de cambio de contrato, aprobación legal/fiscal, factura de prorrateo efectivamente pagada, ni programación del cambio en Stripe Live.
- No se aplicaron migraciones ni variables en Production, ni se fusionó el PR. No se alteró ningún contrato existente ni permisos de organización.
- El motor actual produce una revisión de solo lectura y una estimación de Stripe Test; no se puede afirmar que el ciclo de ampliación/reducción de licencias esté completamente desarrollado.

## Validación requerida

- Compilar y ejecutar TypeScript y la batería offline del commit final de esta fase. El estado READY de la fase 20B no cubre este código.
- Probar con manager + Dirección autenticados, factura Stripe TEST de anualidad vigente, webhook firmado entregado y tenant equivocado; no requiere activar Stripe Live.
- Siguiente frente: solicitud persistente de cambio y revisión doble, procesamiento idempotente de pagos/verificaciones y migración conciliada de clientes actuales, todo primero en QA.
