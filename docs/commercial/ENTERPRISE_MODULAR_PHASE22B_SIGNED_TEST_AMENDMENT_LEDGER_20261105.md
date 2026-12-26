# Enterprise Modular — Phase 22B · Firma y libro de facturas de ampliación TEST

**PR #595 · rama `integration/enterprise-modular-main-20261105` · 5/6 de noviembre 2026.**

## Alcance implementado en código

- `lib/enterprise-qa-seat-amendment-invoice-policy.ts`: validación inmutable de `invoice.paid` de Stripe Test con motivo `subscription_update`, importe íntegramente pagado, MXN, ausencia de descuentos, impuestos comprobados, `paid_at` posterior a aprobación del propietario y anualidad original vigente. Nunca asigna permisos ni altera Stripe.
- `lib/enterprise-qa-seat-amendment-webhook-server.ts` + `app/api/enterprise-modular/test-seat-amendment-webhook/route.ts`: endpoint dedicado que comprueba `stripe-signature` sobre texto crudo y webhook secret propio, rechaza Live, no acepta cuerpos mayores de 256 KiB y devuelve 503 si no logra verificar o guardar evidencia.
- La API recupera de Stripe Test **invoice, subscription y Checkout**. Deben concordar el usuario de Stripe, la suscripción original, precio, moneda, intervalo anual y cantidad actualizada. Verifica el origen contra el `test_request_key` inicial y que el invoice esté unido a la solicitud de cambio, empresa, cotización y revisión exactas en los metadatos tanto del evento firmado como de la factura devuelta por Stripe.
- Exige una solicitud `increase` previamente registrada y una decisión `approve_for_qa_review` de Dirección; toma la factura anual original de `enterprise_modular_test_paid_terms`, nunca de datos aportados únicamente por el cliente.
- `docs/commercial/sql/ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_REVIEW_ONLY_20261105.sql`: propuesta de SQL **sin aplicar** con clave única para el evento, factura y solicitud, FK compuesta por empresa, RLS, acceso exclusivo de `service_role`, trigger contra UPDATE/DELETE y controles en SQL de aprobación/tenant/anualidad vigente. Duplicado idéntico del mismo evento es idempotente, conflicto diferente se rechaza.
- `lib/enterprise-test-webhook-server.ts`: el webhook antiguo de anualidad ignora explícitamente las facturas firmadas y etiquetadas como `enterprise_modular_test_seat_amendment`; las facturas iniciales y renovaciones siguen por su canal original.
- `lib/enterprise-qa-seat-amendment-evidence-read-server.ts`: consulta acotada por propietario/empresa/quote/request, con lectura por lote de hasta 25 solicitudes, sin escrituras.
- Vista del expediente de Dirección muestra el folio e importe TEST de la factura adicional observada. Si hay evidencia en el ledger, el diagnóstico la reconoce mediante comparación exacta de solicitud, empresa, cotización, revisión, suscripción y seats; nunca eleva `tenantSubscriptionVerified` ni `legacyContractsReconciled` a verdadero por el solo hecho de observar una factura. Su conciliación contractual sigue marcada como no certificada para Live.
- `tests/enterprise-modular-qa-seat-amendment-webhook.test.mjs`, integrado al runner offline, cubre denegaciones de tenant, firma, cobro parcial, anualidad reutilizada, impuestos, estado de Stripe, errores temporales, unicidad y ausencia de cambios de licencias.

## Flags (OFF por defecto)

Se requieren todos los flags previos de sandbox, cotizaciones, Checkout TEST, pagos anuales TEST y solicitudes QA, además de:

- `GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_SCHEMA_VERIFIED=1`
- `GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_WEBHOOKS=1` (recepción separada)
- `STRIPE_TEST_SEAT_AMENDMENT_WEBHOOK_SECRET=whsec_...` (endpoint independiente, secreto nunca en frontend)
- `GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_EVIDENCE_READ=1` (vista de Dirección)

El secreto debe configurarse solamente en el entorno QA separado, dentro del panel de Stripe Test, y nunca reutilizar la firma del endpoint principal. Activar flags solo tras comprobar el schema de Supabase QA, roles, permisos y webhooks firmados.

## Límite importante

**Esto todavía no actualiza automáticamente Stripe Test** para producir una factura de ampliación. El endpoint solo observa eventos reales provenientes de un `subscription_update` realizado por un flujo distinto autorizado en el entorno de pruebas, con metadatos correctos. Sin dicho flujo no se puede producir evidencia para el ledger. Un pago `invoice.paid` puede tener múltiples causas; se exige cobro automático, firma del evento y vínculo exacto a una solicitud. Una factura Stripe Test tampoco es una factura fiscal CFDI mexicana.

**No se ha aplicado el SQL, activado un flag, generado un cargo, cambiado licencias, fusionado el PR ni desplegado a producción.** No es apto para Stripe Live. Faltan pruebas autenticadas y concurrentes en Supabase QA, configuración y firma de webhook real, reconciliación contra la rama `main`, conciliación fiscal y contratos anteriores, y el escritor comercial verificado para aplicar ampliaciones/reducciones.

## Siguiente

1. Validar DB y DDL en sandbox aislado, con pruebas SQL transaccionales y rol/tenant.
2. Crear flujo **TEST** separado para ejecutar una actualización de suscripción, bajo nueva aprobación explícita y vista previa de factura, incluyendo metadatos de la solicitud.
3. Conectar la factura firmada con conciliación final de TEST, sin activar derechos reales y sin cobros Live.
