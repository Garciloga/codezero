# Enterprise Modular · Fase 20B — renovación, impagos y revisión de gracia (QA)

**Fecha:** 2026-11-05 · **PR:** #595 · **Rama:** `integration/enterprise-modular-main-20261105`. Solo borrador: sin merge ni publicación Live.

## Implementación

- `lib/enterprise-modular-renewal-review.ts`: motor determinista de evaluación read-only que cruza anualidades pagadas inmutables con eventos firmados de Stripe TEST.
- Compara la hora original del evento, no la hora en que llegó al sistema, evitando que la entrega tardía de webhooks invierta la lectura de impagos recuperados.
- Clasifica `paid_period_current`, `paid_period_expired`, `no_verified_payment` y `conflicting_evidence`, con motivos explícitos de revisión.
- Distingue impagos posteriores al último evento pagado frente a intentos previos recuperados; detecta varias suscripciones en una cotización, períodos de pago incompatibles, faltas de asociación con el comprobante, cancelaciones observadas e historiales truncados.
- La ventana de gracia es **solo un candidato para revisión** de 0–30 días, por defecto 0. Nunca prorroga la suscripción, cambia contratos ni concede o suspende licencias.
- `lib/enterprise-test-owner-evidence-server.ts` expone el instante `stripe_event_created` desde las filas QA existentes; conserva la validación del propietario y el filtro obligatorio por organización y cotización.
- `app/admin/direccion/cotizaciones/[quoteId]/page.tsx` presenta el diagnóstico del propietario detrás de **ambos** flags existentes de lectura (`GARCILOGA_ENTERPRISE_TEST_EVIDENCE_READ` y `GARCILOGA_ENTERPRISE_TEST_PAID_TERMS_READ`, además de los flags de quote/QA). Nunca muestra un botón para renovar, cobrar, suspender o conceder.
- `tests/enterprise-modular-renewal-review.test.mjs` incorpora escenarios de renovación, impago recuperado, vencimiento, gracia solo consultiva, anomalías, aislamiento de evidencia y denegación de escrituras. Está incluido en `scripts/enterprise-modular-offline-check.mjs`.

## Límites y condiciones

Los registros son de Stripe TEST. Una anualidad visible no significa que la suscripción esté activa en Stripe ahora, ni que sea un contrato válido de producción. Cuando faltan registros, las consultas fallan, hay varias suscripciones o se agotó la ventana del historial, el diagnóstico exige intervención de Dirección.

**No se han aplicado migraciones SQL nuevas**: las consultas leen únicamente columnas que ya existen en la tabla de comprobantes QA. Los interruptores están apagados por defecto y no se han tocado Stripe Live, Supabase Production, precios, impuestos, descuentos, entitlement Live, migraciones de clientes, renovaciones reales ni cobros.

El `READY` de una vista previa anterior no valida el commit más reciente: el runner offline, la compilación Next.js/TypeScript y el recorrido autenticado siguen pendientes de comprobar para esta fase.

## Siguiente frente

Implementar el expediente de cambios de seats con consentimiento y aprobación explícita, documentación fiscal/CFDI y reconciliación del contrato existente, sin activar un camino Live antes de verificarlo con facturas, webhooks y dos sesiones QA.
