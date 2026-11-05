# Fase 15 · Stripe Test firmado, intención durable y comprobantes inmutables

Fecha: 5 de noviembre de 2026. Candidata PR #595. **Solo QA; sin producción, Stripe Live ni cobros.**

## Qué se desarrolló

1. **Reserva durable antes de Stripe:** `lib/enterprise-test-checkout-intent-server.ts` guarda `request_key`, organización, cotización, revisión, usuario autorizado, Price, licencias e importe anual exacto. El `session_id` de Stripe Test solo puede asociarse una vez. Reintentos con el mismo token recuperan el intento original; reusar un token con otra cotización, empresa o precio se rechaza.
2. **Checkout Test conectado a la reserva:** `lib/enterprise-stripe-test-checkout-server.ts` continúa exigiendo una cotización `owner_approved` válida y el precio anual verificado en Stripe. Añade el `test_request_key` a los metadatos de Checkout y de la suscripción. Una respuesta de red ambigua puede recuperar la sesión original sin crear una segunda compra de prueba.
3. **Webhook completamente separado:** `POST /api/enterprise-modular/test-webhook`, independiente del `/api/stripe/webhook` operativo. Usa **raw body + firma `Stripe-Signature`** y la clave `STRIPE_TEST_WEBHOOK_SECRET` únicamente en servidor. Rechaza `livemode=true`, payloads excesivos, firmas inválidas y eventos sin relación con una intención registrada.
4. **Verificación activa del proveedor:** `lib/enterprise-test-webhook-server.ts` vuelve a consultar Checkout, Subscription e Invoice directamente en Stripe Test, valida metadatos, producto/Price, periodicidad anual, cantidad, MXN y total esperado contra la cotización aprobada. Un evento `invoice.paid` debe mostrar factura efectivamente pagada y el importe esperado. `checkout.session.completed` **solo se registra como visto**, no como pago acreditado.
5. **Evidencia append-only:** `enterprise_modular_test_payment_receipts` registra eventos firmados, con clave única del evento y deduplicación por factura/tipo; la FK compuesta vincula empresa, cotización, revisión, sesión, Price, licencias e importe con una intención existente. No se pueden actualizar ni borrar comprobantes por las rutas de aplicación.
6. **Sin acceso a módulos:** incluso una factura marcada como `paid_test` no modifica contratos, entitlements, licencias, plan personal, Stripe Live, descuentos ni sistemas de facturación heredados.

## Banderas y secretos de prueba (desactivados por defecto)

Además de las anteriores banderas de sandbox y de cotizaciones, el webhook exige `GARCILOGA_ENTERPRISE_STRIPE_TEST_WEBHOOKS=1` y `STRIPE_TEST_WEBHOOK_SECRET` (`whsec_`). La ruta Checkout Test exige `STRIPE_TEST_SECRET_KEY` (`sk_test_`). Nunca se reutiliza el secreto `STRIPE_WEBHOOK_SECRET` del webhook productivo. No introducir claves en el navegador, GitHub ni documentos.

**No se ha configurado un destino webhook real en Stripe Test ni se han habilitado estas banderas.** No se han disparado pagos ni suscripciones.

## Base de datos Supabase QA

Aplicada únicamente al proyecto aislado de QA la migración `qa_enterprise_test_checkout_intents_and_receipts_20261105` cuyo SQL está en `docs/commercial/sql/ENTERPRISE_MODULAR_TEST_EVIDENCE_QA_ONLY_20261105.sql`. Dos tablas con RLS, acceso restringido a service_role y 0 filas.

Advisors posteriores detectaron una FK compuesta sin índice. Se aplicó solo a QA `qa_enterprise_test_checkout_intent_quote_fk_index_20261105` (`docs/commercial/sql/ENTERPRISE_TEST_CHECKOUT_INTENT_FK_QA_ONLY_20261105.sql`) y se incorporó ese índice a la fuente SQL original.

Se ejecutó `docs/commercial/sql/ENTERPRISE_TEST_WEBHOOK_DB_SMOKE_ROLLBACK_20261105.sql` con cotización sintética creada a partir de una membresía de QA, **8/8 pruebas SQL aprobadas**: referencia correcta, request_key único, asociación única a sesión, imposibilidad de reasignación, FK hacia la intención, evento único, recibo inmutable y bloqueo de cantidad manipulada. El lote terminó con `ROLLBACK` y una consulta posterior verificó **0 intenciones, 0 comprobantes, 0 cotizaciones y 0 revisiones**.

Los avisos informativos `rls_enabled_no_policy` son intencionales para tablas backend sin privilegios directos de usuario. Consultar el documento oficial de [Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

## Pruebas y pendientes

- `tests/enterprise-test-webhook-guards.test.mjs`: firmas, modo TEST, importes, vinculación, idempotencia, ausencia de grants.
- `tests/enterprise-test-webhook-signatures.test.mjs`: firma criptográfica sintética correcta, contenido adulterado y secreto erróneo.
- Ambas incluidas en el runner `npm run test:enterprise-modular:offline` y en el workflow específico.
- Compilación independiente de Vercel Preview solicitada para el PR #595. El primer intento encontró una aserción estática demasiado literal sobre `price?.id`, ya corregida. **No declarar READY hasta leer el resultado posterior.**
- Aún falta configurar el endpoint y el secreto dedicado en Stripe Test, validar envíos auténticos firmados, recuperar un propietario interno verificado en QA, ejecutar dos conexiones SQL concurrentes y probar todo el recorrido cliente / owner / pago con cuentas de prueba.
- **No activar venta Live ni entitlements:** faltan verificación fiscal e IVA, reconciliación de contratos antiguos, atención de fallos/renovaciones de factura y aprobación comercial expresa del propietario. E2E generales no bloquean el desarrollo, pero sí se requiere evidencia específica para autorización y cobros.

La función de recepción de eventos es un registro de evidencia solamente. La transición comercial pagada sigue fuera de alcance y desactivada.
