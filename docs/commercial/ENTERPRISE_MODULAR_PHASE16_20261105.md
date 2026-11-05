# Enterprise Modular · Fase 16 · Contratos heredados, ciclo anual e impuestos

**Fecha:** 5 de noviembre de 2026. **PR:** #595, rama `integration/enterprise-modular-main-20261105`. Sin merge ni publicación en producción.

## 1. Prevención de cobro duplicado

- `lib/enterprise-modular-legacy-collision.ts`: política pura y conservadora para contratos vigentes, suscripciones de módulos activas/incompletas/morosas, períodos pagados aunque se hayan cancelado, pedidos de licencias no cerrados y derechos pagados todavía activos. Cualquier estado desconocido se bloquea, no se transforma en contrato nuevo.
- `lib/enterprise-modular-legacy-audit-server.ts`: consulta exclusivamente de lectura, en servidor, acotada a la organización autenticada; no infiere que un error de Supabase sea una empresa sin contratos. Requiere revisión comercial del propietario para reconciliar clientes existentes.
- `lib/enterprise-stripe-test-checkout-server.ts`: invoca `requireEnterpriseNoLegacyDoubleCharge` antes de preparar un Checkout; la API comunica conflicto si ya hay contrato que requiere migración.
- **No se han migrado, actualizado, extinguido ni duplicado contratos antiguos.**

## 2. Renovaciones, intentos fallidos y cancelaciones

- `lib/enterprise-modular-test-lifecycle.ts`: clasificador determinista `initial_paid_test`, `annual_renewal_paid_test`, `payment_failed_test`, `cancellation_scheduled_test`, `cancellation_reversed_test`, `canceled_test`. Nunca concede ni revoca entitlements.
- Webhook Stripe TEST ahora acepta `customer.subscription.updated` **solo** si cambió `cancel_at_period_end`, y `customer.subscription.deleted`. Compara la notificación firmada con el estado consultado en Stripe y con la intención/cotización verificada. Ignora actualizaciones de suscripción no relacionadas con cancelación.
- Los eventos `invoice.paid` distinguen contratación inicial y renovación anual según `billing_reason`. Cupones y cargos por cambios no aprobados se rechazan.
- Los pagos fallidos se registran como evidencia; múltiples intentos sobre la misma factura conservan IDs de evento independientes.
- `lib/enterprise-test-cancellation-server.ts` y `POST /api/enterprise-modular/test-cancellation`: cancelación **SOLO TEST** al final del período, con sesión de administrador verificada, consentimiento expreso, token de intención de Checkout y comprobación cruzada de Stripe. Rechaza suscripciones ajenas o no activas. Sin cancelaciones inmediatas ni reembolsos.
- La cancelación está apagada por defecto: `GARCILOGA_ENTERPRISE_TEST_CANCELLATIONS=1` exige previamente los interruptores de sandbox y Stripe TEST.
- El expediente de Dirección presenta el estado de renovación, fallos y cancelaciones como **eventos de TEST**, no movimientos de dinero Live.

## 3. Política fiscal sin supuestos de IVA

- `lib/enterprise-modular-tax-policy.ts`: verifica moneda, subtotal pre-impuestos aprobado, cálculo del proveedor, descuentos, total, importe pagado y saldo cero. Requiere estatus fiscal `complete` para impuestos positivos.
- No calcula automáticamente IVA a tasa fija; la obligación fiscal y el CFDI en México dependen de tratamiento fiscal verificado.
- La función `requireFiscalLaunchApproval` exige explícitamente aprobación de precios, registro fiscal, política de facturación y revisión de obligaciones mexicanas antes de una contratación Live. **No está conectada a un circuito Live**: no representa una certificación tributaria.
- `invoice.paid` en Stripe Test usa `verifyAnnualTestInvoice`; la factura no puede marcarse como pagada cuando falta saldo o no coincide el total.

## 4. Persistencia y QA

- Migración **exclusivamente QA** `qa_enterprise_modular_test_lifecycle_events_20261105`:
  `docs/commercial/sql/ENTERPRISE_TEST_LIFECYCLE_QA_ONLY_20261105.sql`. Amplía restricciones de comprobantes Stripe Test a renovaciones, fallos y cancelaciones. Mantiene RLS, ACL de servicio e inmutabilidad.
- El índice único de facturas pagadas permite solo un comprobante de pago por factura; los intentos fallidos de una misma factura pueden tener múltiples eventos firmados. Nunca genera grants.
- **13/13 verificaciones PostgreSQL con ROLLBACK** en `docs/commercial/sql/ENTERPRISE_TEST_LIFECYCLE_SMOKE_ROLLBACK_20261105.sql`, usando una intención/sesión/empresa sintéticas de QA, todas reversibles. No se ejecutó ninguna operación de Stripe Live ni se crearon expedientes persistentes.
- `tests/enterprise-modular-commercial-lifecycle.test.mjs`: pruebas dinámicas del bloqueo de contratos, impuestos, estados anuales, autorización de cancelación y entorno de pruebas.
- La batería y typecheck de Vercel deberán certificar el último commit del PR, NO presumir éxito a partir de un READY anterior.

## 5. Preparación de licencias y estado de completitud

- `lib/enterprise-modular-activation-readiness.ts` y pantalla de propietario: muestra por módulo los mapeos de catálogo no certificados y bloqueos de activación. No existen escrituras de contratos o entitlements en ese flujo.
- Las propuestas `harkat_commercial`, `finance_pro` y `nara_copilot` siguen sin una correspondencia comercial verificada en el catálogo; las rutas `workforce_pro` y otros módulos contienen capacidades pendientes. **No debe venderse ni activar licencias basándose solamente en el cotizador.**
- El desarrollo de la operación Live aún requiere: certificación funcional por módulo, fuente de derechos contractuales, conciliación con contratos previos, factura/CFDI y política fiscal aprobada, reembolsos, reducción/aumento de asientos con prorrateo verificado, reglas de gracia/cancelación, auditoría y aprobación final del propietario.
- QA necesita finalizar una contratación de prueba con dos sesiones web y un webhook Stripe TEST entregado realmente; los secretos QA específicos aún no estaban disponibles en la rama al último diagnóstico. Por eso todos los controles de escritura/Stripe TEST siguen cerrados por defecto.

**Conclusión:** los frentes de prevención de duplicados, ciclo anual TEST y verificación de impuestos están desarrollados como código y política de QA. **No equivale a contratación LIVE completa ni a 100 % de desarrollo comercial.**

## Verificación adicional en Vercel (5 nov 2026)

- Preview `dpl_WLD4SdNtUhdXLjimptvBXZkVTLpt`, commit `e82233c015ad1e0dcb911b76325442aa7c21aa8d`: prebuild del sistema Enterprise Modular **95 tests PASS / 0 FAIL**, incluidos los nuevos controles de contratos antiguos, anualidades, impuestos, cancelación TEST y no activación automática. Falta confirmar el estado final de esa compilación antes de declararla READY.
- El ajuste posterior `lib/enterprise-stripe-test-checkout-server.ts` permite simular **Stripe Tax solo si** `GARCILOGA_ENTERPRISE_STRIPE_TEST_AUTOMATIC_TAX=1` **y** `GARCILOGA_ENTERPRISE_TAX_REGISTRATION_VERIFIED=1`, solicitando dirección de facturación. Si faltan, Checkout TEST no activa cálculo automático. No se fijó por código ninguna tasa de IVA. La nueva comprobación está en `tests/enterprise-modular-commercial-lifecycle.test.mjs`. Preview final solicitada: `dpl_6djyyV54YP1EpTtiD6TRnzXd3ZA1`, commit `c5341a4dac327c125740d888178aeed02102ae99`.
- Las rutas siguen apagadas con banderas por defecto. No existen evidencias de tarjetas TEST cobradas ni de acceso funcional a módulos contratado.
