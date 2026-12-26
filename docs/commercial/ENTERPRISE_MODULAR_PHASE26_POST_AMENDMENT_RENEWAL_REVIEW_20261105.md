# Enterprise Modular — Fase 26 · Renovación anual después de ampliar licencias

**Contexto:** PR #595, rama `integration/enterprise-modular-main-20261105`. QA únicamente. Fecha de desarrollo: 5 de noviembre de 2026, America/Mexico_City.

## Problema verificado en código existente

El manejador anual `lib/enterprise-test-webhook-server.ts` conserva la comprobación de que la cantidad actual de `subscription.items[0]` sea igual a la cantidad de la solicitud Checkout original `intent.seatCount`. Esta regla **es correcta para proteger la anualidad inicial**, pero deja de ser compatible con futuras renovaciones después de una ampliación pagada: Stripe tiene una cantidad actualizada y el Checkout inicial/clave foránea no se pueden reescribir. La factura de actualización (`billing_reason=subscription_update`) tampoco sustituye a la factura de renovación (`subscription_cycle`). Este frente debe preservarlas como tres evidencias distintas. Véase documentación oficial: https://docs.stripe.com/api/invoices/object y https://docs.stripe.com/api/subscriptions/update.

## Desarrollo incorporado (sin escrituras)

- `lib/enterprise-qa-seat-renewal-continuity.ts`: política pura que compara factura inicial, ampliación TEST pagada, misma empresa/cotización/revisión/solicitud, suscripción y tarifa anual activa, cantidad actual y nueva factura de ciclo. Verifica periodo posterior a anualidad inicial, factura diferente, subtotal por licencia anual, moneda MXN, Stripe TEST, pago íntegro, fechas y ausencia de descuentos. El resultado **nunca** concede derechos ni certifica pago fiscal/Live.
- `lib/enterprise-qa-post-amendment-renewal-server.ts`: lectura de un registro inmutable QA de ampliación, de la solicitud original y su annual paid term, con doble comprobación de empresa y revisión del propietario. Después usa **solo Stripe Test GET** de suscripción y factura más reciente. Requiere `GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_READ=1`, dependiente de los flags QA de lectura anteriores; queda OFF por defecto.
- `app/admin/direccion/cotizaciones/[quoteId]/page.tsx`: sección de renovación posterior a ampliación que muestra pago pendiente, futura renovación, factura Stripe Test pagada aún **sin evento firmado separado** o inconsistencias, con causas explicativas y sin botones de mutación.
- `tests/enterprise-modular-qa-post-amendment-renewal.test.mjs` integrado al runner offline; verifica los casos de empresa ajena, modificación de precio, seats, estado pendiente, anomalías de facturas y fechas. No reemplaza pruebas E2E con Stripe.
- `docs/commercial/sql/ENTERPRISE_QA_SEAT_POST_AMENDMENT_RENEWAL_LEDGER_REVIEW_ONLY_20261105.sql`: **solo borrador** de tabla separada, immutable/RLS/servicio exclusivo, enlazada a la factura adicional, solicitud, suscripción, empresa y cantidad pagada. No se aplica todavía porque no existe el webhook escritor firmado de renovaciones. Nunca debe añadirse al ledger Checkout original ni activarse sobre clientes reales.

## Bloqueos pendientes para desarrollar

1. Implementar webhook TEST separado que reconcilie `invoice.paid` con motivo `subscription_cycle`, verificando firma y recuperación de factura/cliente/suscripción original con Stripe, periodos, IVA, importe anual y factura anterior. Aplicar su migración **solo después** de revisar la API y probar SQL en una base QA aislada.
2. Ajustar la ruta de eventos anual original sin alterar comprobantes anteriores. No ignorar silenciosamente renovaciones legítimas si todavía no existe un escritor nuevo; reconocer el bloqueo de forma explícita para evitar falsos positivos de pagos.
3. Verificar clientes de prueba con facturas firmadas, reintentos concurrentes, importes truncados y permisos de múltiples empresas.
4. Resolver el gran desfase del PR frente a `main` antes de cualquier fusión. E2E/GitHub Actions no son un bloqueo automático para continuar desarrollando, pero tampoco certifican cobros.
5. Stripe Live, cambios contractuales y CFDI siguen sin autorización ni implementación.

**Estado:** desarrollo de diagnóstico y diseño de ledger completados en rama. No se aplicó SQL nuevo ni se modificó Stripe Test, producción, derechos o contratos.
