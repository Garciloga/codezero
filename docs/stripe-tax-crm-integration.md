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

## 4. Requiere aprobación específica (no realizado)

- Suscribir el endpoint de webhook **live** a los eventos nuevos (`credit_note.*`, `refund.*`,
  `charge.refunded`, `invoice.finalized|voided|marked_uncollectible|updated`). Sin ello, la conciliación
  diaria igualmente captura facturas y notas de crédito.
- Activar Stripe Tax/registro fiscal o `automatic_tax` en los Checkouts no-Talent. Este cambio no lo
  hace: activarlo cambiaría el importe cobrado al cliente.
- Aplicar la migración en producción.
