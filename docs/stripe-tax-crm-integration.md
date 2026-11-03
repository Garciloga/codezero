# Stripe Tax en CRM y Finanzas — 2026-11-03

Stripe es la fuente de verdad fiscal. Garciloga **copia** subtotal, descuentos, impuestos y total de cada
documento de Stripe; no calcula tasas, no aplica porcentajes fijos, no modifica precios y no habilita ni
cambia la configuración de Stripe Tax.

## 1. Inspección de la integración actual

| Flujo | Estado de impuestos antes de este cambio |
| --- | --- |
| Checkout de planes, asientos, tutor IA y oportunidades (`app/api/**/checkout`) | Sin `automatic_tax` ni `tax_rates`: Stripe calcula 0 salvo configuración en el dashboard. **No se modificó.** |
| Talent (`lib/talent/finance/*`) | Live: `automatic_tax` + `tax_behavior: exclusive`; ledger propio (`invoice.total_taxes`). Sus eventos se enrutan antes y no pasan por este ledger. |
| Webhook `app/api/stripe/webhook` | Firma verificada + lease idempotente por `event.id` (`stripe_claim_webhook_event`). Sólo registraba pagos de asientos (`bi_finance_payments`) sin desglose fiscal. |
| Conciliación `/internal/finance/stripe` | Balance transactions y payouts; sin impuestos por operación. |

## 2. Qué se implementó

- **`lib/stripe-tax-ledger.ts`** (puro): normaliza facturas, notas de crédito, Checkout en modo `payment`
  sin factura y reembolsos. Soporta `total_taxes` (API actual) y `total_tax_amounts`/`tax_amounts` (legado),
  impuestos inclusivos y exclusivos, `taxability_reason`, jurisdicción (país/estado/tipo/porcentaje
  de la `tax_rate` que Stripe aplicó), exención del cliente (`exempt`, `reverse`), prorrateos y motivo
  de facturación (alta, renovación, cambio de plan). Las inconsistencias se **marcan para revisión**
  (`TOTAL_EXCLUDING_TAX_MISMATCH`, `TAX_SUM_MISMATCH`, `AUTOMATIC_TAX_REQUIRES_LOCATION_INPUTS`,
  `TAX_BREAKDOWN_MISSING`, `REFUND_WITHOUT_CREDIT_NOTE`) y nunca se "corrigen".
- **Migración `20261106090000_finance_stripe_tax_documents.sql`**: una fila por objeto Stripe
  (`stripe_id` PK), moneda, fechas (emisión/pago), referencia/folio, cliente, factura, suscripción,
  organización y perfil, estado, `tax_lines` JSON, `check(tax = tax_inclusive + tax_exclusive)`.
  RPC `finance_stripe_tax_upsert_v1`: un snapshot más antiguo nunca sobrescribe uno más reciente y la
  identidad (tipo, moneda, modo) es inmutable. Sólo `service_role`.
- **Webhook**: `recordStripeTaxEvent` corre dentro del lease existente y vuelve a **leer** el objeto en
  Stripe (`retrieve`/`list`; nunca `create`/`update`). Eventos: `invoice.finalized|paid|payment_failed|voided|marked_uncollectible|updated`,
  `credit_note.created|updated|voided`, `checkout.session.completed|async_payment_succeeded`,
  `charge.refunded`, `refund.created|updated`. Las facturas en borrador no se registran.
- **Reembolsos**: Stripe no desglosa el impuesto de un reembolso. Si una nota de crédito lo liquida, el
  impuesto revertido es el de la nota; si no, se muestra aparte como "Reembolso sin nota de crédito" y
  no se le estima impuesto.
- **Conciliación** (`syncStripeTaxDocuments`): relee facturas y notas de crédito del periodo y reemplaza
  snapshots que difieren de Stripe. Se ejecuta con "Importar y conciliar" y en el pase diario
  (`lib/finance-daily.ts`, últimos 3 días).
- **CRM** (`/admin/direccion/clientes/[id]`): sección "Desglose fiscal de operaciones (Stripe)" con KPI
  y tabla por operación (fecha, tipo, referencia, subtotal, descuento, impuestos por jurisdicción,
  inclusivo/adicional, total, moneda, estado).
- **Finanzas** (`/internal/finance/stripe`): KPI por moneda: cobrado, ingreso sin impuestos, impuestos
  cobrados (incluidos/adicionales), descuentos, notas de crédito, ingreso neto e impuesto neto.
  Muestra sólo documentos del modo de la llave configurada (test o live).

## 3. Pruebas y resultados

| Prueba | Resultado |
| --- | --- |
| `node --experimental-strip-types --test tests/stripe-tax-ledger.test.mjs` (11 casos: IVA exclusivo MX, IVA inclusivo UE, reverse charge/exento, renovación, prorrateo/cambio de plan, nota de crédito, reembolso sin nota, Checkout `payment`, sin Stripe Tax = 0, conciliación, replays del webhook) | **PASS** 11/11 |
| `node scripts/stripe-tax-ledger-db-check.mjs` (PGlite, como `service_role`: replay sin duplicados, orden, identidad inmutable, `check` de impuestos, privilegios) | **PASS** 6/6 |
| Regresión Stripe/finanzas/p0 (`tests/stripe-*`, `finance-*`, `p0-*`, asientos, oportunidades, dirección) | **PASS** 253/253 |
| `tsc --noEmit` | **PASS** |
| Stripe Test Mode real (Checkout + webhooks firmados con `stripe listen`) | **NOT RUN** — esta sesión no tiene `STRIPE_SECRET_KEY` de prueba ni CLI de Stripe. Los fixtures reproducen la forma de objetos de Test Mode. |

### Validación pendiente en Stripe Test Mode (sin cobros reales)

1. Aplicar la migración en el entorno de pruebas.
2. Con `sk_test_…`: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
3. `stripe trigger invoice.paid`, `stripe trigger credit_note.created`, `stripe trigger charge.refunded`,
   y un Checkout con tarjeta `4242 4242 4242 4242` y dirección MX/UE.
4. Verificar una fila por objeto en `finance_stripe_tax_documents`; repetir la entrega del evento
   (`stripe events resend evt_…`) y confirmar que no se duplica.
5. Ejecutar "Importar y conciliar" y comprobar que no reporta diferencias.

## 4. Activación de Stripe Tax: lista para despliegue (aprobada 2026-11-03)

El código queda listo y **apagado** hasta que se defina `GARCILOGA_STRIPE_TAX_ENABLED=1`.

- `lib/stripe-tax-config.ts`: con la bandera activa, los Checkouts de plan, asientos y oportunidades
  usan `automatic_tax`, piden dirección de facturación y aceptan RFC/Tax ID.
- **Impuesto incluido en el precio** (`tax_behavior: inclusive`): el cliente paga lo mismo que hoy
  (249/699 MXN, etc.) y Stripe separa el IVA. Un precio que no sea explícitamente inclusivo se rechaza
  (`PRICE_TAX_BEHAVIOR_MISMATCH`), así que no se puede subir un precio ni cobrar impuesto dos veces.
  No se usan `tax_rates` manuales junto con `automatic_tax`.
- `scripts/stripe-webhook-tax-events.mjs`: agrega los eventos fiscales al endpoint existente. Corre en
  modo de prueba (dry run) por defecto; con una llave live exige `--live` y solo agrega eventos, nunca
  quita ninguno.

### Pasos para el despliegue (los hace el propietario con acceso a Stripe)

1. Dashboard de Stripe → Tax: domicilio de origen, código fiscal del producto (servicios digitales o
   educación, según el contador) y **registro en México**. Sin registro, Stripe calcula 0
   (`not_collecting`).
2. Precios Starter/Pro (mensual/anual, MXN/USD), asientos y tutor IA: `tax_behavior = inclusive`.
   Stripe no permite cambiar este campo en un precio existente que ya fijó su comportamiento: se crea
   un precio nuevo con el mismo importe y se actualizan los `STRIPE_*_PRICE_ID`.
3. Primero en modo de prueba: `STRIPE_SECRET_KEY=sk_test_… node scripts/stripe-webhook-tax-events.mjs --url https://<host>/api/stripe/webhook --apply`.
4. Aplicar la migración `20261106090000_finance_stripe_tax_documents.sql`.
5. Definir `GARCILOGA_STRIPE_TAX_ENABLED=1`, hacer un Checkout de prueba con la tarjeta 4242 y una
   dirección MX, y verificar el IVA incluido en `/internal/finance/stripe`.
6. Repetir los pasos 3 y 5 en live con `--live`.

### Limitaciones conocidas

- Las suscripciones existentes no cambian (siguen sin `automatic_tax`). Migrarlas es una acción aparte.
- El flujo de mejora con descuento del propietario (`lib/p0/owner-amendment-server.ts`) excluye a
  propósito las suscripciones con impuesto automático: para esas suscripciones la mejora con descuento
  no se ofrece. No se relajó porque prorratear con impuesto requiere revisarlo aparte.
- El tratamiento del IVA (tasa general, exención educativa del art. 15-IV, RFC, CFDI) lo debe confirmar
  el contador (`PRICING.md`).
