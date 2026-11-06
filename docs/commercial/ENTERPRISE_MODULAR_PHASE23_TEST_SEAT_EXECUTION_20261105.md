# Enterprise Modular — Fase 23: ampliaciones Stripe TEST con reserva única

**PR:** #595 DRAFT, rama `integration/enterprise-modular-main-20261105`. No producción.

**Actualización Fase 24:** los tres borradores SQL de solicitudes, reservas y facturas ya fueron aplicados y verificados **únicamente en Supabase `garciloga-qa`**, sin flags ni Stripe activados. Consultar `ENTERPRISE_MODULAR_PHASE24_QA_SCHEMA_VALIDATED_20261105.md`. Las frases posteriores «SQL sin aplicar» describen el estado anterior a esta actualización y **siguen siendo ciertas para producción**, no para el entorno QA.

## Arquitectura implementada

- `lib/enterprise-qa-seat-invoice-metadata.ts` extrae metadata del snapshot `invoice.parent.subscription_details.metadata`, NO de `invoice.metadata`. La clasificación requiere `billing_reason=subscription_update` para que un futuro `subscription_cycle` no sea confundido con una ampliación. La metadata se adjunta a la suscripción, preservando la identidad base del Checkout TEST.
- `lib/enterprise-qa-seat-test-execution-server.ts` contiene un único camino servidor a `stripe.subscriptions.update`:
  - `sk_test_` únicamente, flags QA verificados y tope estricto `GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_MAX_CENTS`;
  - sesión actual de propietario verificado mediante `reviewOwnerDetail`, consentimiento empresarial de otra cuenta, revisión de Dirección `approved_for_qa_review` emitida por el mismo propietario;
  - cuota previamente aceptada, cuota revisada sin cambios, período anual TEST pagado y relacionado al `test_request_key` original;
  - una sola suscripción activa, cobro automático, período no vencido, una sola partida anual con precio MXN, sin cancelación, sin actualización previa pendiente;
  - vista previa nueva de Stripe `invoices.createPreview` en fecha de prorrateo fija; la cantidad que Stripe indica debe coincidir **exactamente** con la estimación aprobada y con el tope del laboratorio;
  - reserva persistente **antes** del único cambio de cantidad, seguida por una segunda lectura del proveedor;
  - `payment_behavior=pending_if_incomplete`, `proration_behavior=always_invoice`, `proration_date` idéntico al de la vista previa; clave idempotente vinculada a la operación persistida.
- `docs/commercial/sql/ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql` crea tabla append-only y RPC transaccional de un solo uso, con RLS, grants exclusivos de service_role, candado SQL por suscripción, clave única por suscripción y por operación, comprobación de empresa, quote, anualidad TEST y aprobación de Dirección. **SOLO BORRADOR, SIN EJECUTAR**.
- `app/api/enterprise-modular/test-seat-execute/route.ts` comprueba sesión, origen, autorización expresa `I_AUTHORIZE_ONE_STRIPE_TEST_SEAT_INCREASE` y rate limit.
- `app/admin/direccion/cotizaciones/enterprise-qa-seat-test-execution-controls.tsx` agrega checkbox de autorización TEST y botón separado del control de revisión comercial. Solo aparece bajo el nuevo flag del servidor y cuando la solicitud está aprobada en QA.
- `lib/enterprise-qa-seat-amendment-webhook-server.ts` admite los casos de metadata pendientes, pero **nunca** acepta una factura sin evento Stripe firmado, `subscription_update`, reserva única en DB, coincidencia proveedor+tenant+quote+seats+invoice+cliente+fecha y pago verificado. Recupera metadata del invoice snapshot si está presente y comprueba explícitamente si contradice la solicitud. Requiere que la suscripción reportada por Stripe ya tenga los nuevos seats y sus metadatos de solicitud aplicados; si aún no los tiene, produce 503 para retry del webhook.
- `lib/enterprise-test-webhook-server.ts` excluye los eventos `invoice.paid` **y** `invoice.payment_failed` de `subscription_update` de su ledger de facturas anuales. Las renovaciones `subscription_cycle` permanecen en su flujo original.
- La tabla append-only de facturas de ampliación exige también una reserva válida anterior al pago, considerando la resolución de segundos de Stripe frente a milisegundos de PostgreSQL.

## Gating (OFF por defecto)

Además de todos los flags previos para sandbox, cotizaciones, TEST checkout, pago anual, revisión de solicitudes y esquema de facturas:

```env
GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_SCHEMA_VERIFIED=0
GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_WRITES=0
GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_MAX_CENTS=0
```

Cambiar a `1` requiere ensayar el schema en una base aislada, verificar su RLS, casos de concurrencia y límites de Stripe TEST, y la decisión explícita del propietario. El tope monetario máximo autorizado por el código es **100,000 MXN de prueba** (`10000000` centavos); se recomienda fijar uno muchísimo menor para QA. El máximo no es un precio comercial.

## Orden de esquemas SQL QA (no aplicar a producción)

1. Esquema previo de quotes, checkout intents, recibos de pago TEST y períodos anuales TEST.
2. `ENTERPRISE_QA_SEAT_CHANGE_REQUESTS_REVIEW_ONLY_20261105.sql`.
3. `ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql`.
4. `ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_REVIEW_ONLY_20261105.sql`.

El esquema de facturas de ampliación referencia explícitamente las reservas de ejecución. Debe verificarse la compatibilidad exacta de nombres/columnas y restricciones de todos los scripts en una base limpia antes de aplicar cualquiera.

## Semántica de replay y pagos pendientes

- Una ejecución reservada con resultado de red incierto **no se reenvía a Stripe**; recuperar la misma solicitud y `operation_key` únicamente devuelve el estado de reserva.
- Una reserva de ejecución impide cualquier segunda operación sobre la misma suscripción de QA. Es un control deliberadamente más restrictivo que producción.
- El HTTP de éxito indica solamente que se **intentó** la operación TEST, no que se pagó ni que se aplicó el cambio de licencias.
- La factura firmada, pagada y observada en el ledger es evidencia para revisión humana, no autorización Live ni cambio de derechos.
- Un pago que requiere SCA o queda pendiente puede necesitar acciones manuales y recibos posteriores; este desarrollo no incluye un recuperador de pagos ni resuelve automáticamente su estado.
- El registro de ampliación solo contiene evidencia TEST y aún no soluciona el comportamiento de una renovación anual posterior a una ampliación, ni la nueva cantidad contractual de seats en producción. Estos casos siguen como pendientes de reconciliación.

## Validaciones pendientes obligatorias para activar el flag

Compilación TypeScript/Next y tests offline por commit exacto; SQL RLS y restricciones en Supabase QA; pruebas concurrentes y replay; Stripe TEST con la cantidad inicialmente contratada; tarjeta TEST de pago exitoso y una de fallo/SCA; invoice snapshot metadata con API actual; webhook firmado con entrega y reintento reales; validación de no cambios en entitlements; conciliación con `main`. E2E no bloquea el desarrollo o la vista previa, **pero no se afirmará que un cobro real es seguro sin validación de proveedor**.

**Sin migraciones aplicadas, sin Live, sin cambios de licencias reales y sin merge.**
