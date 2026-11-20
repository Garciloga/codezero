// Crea (o verifica) los precios de los planes Garciloga 360° aprobados en Stripe TEST MODE.
// Idempotente por lookup_key: gc360_<plan>_month (mensual flexible) y gc360_<plan>_year (anual).
// Se niega a ejecutar si la cuenta responde livemode=true, aunque la llave parezca de prueba.
// Uso: STRIPE_SECRET_KEY=sk_test_... node --experimental-strip-types scripts/garciloga-360-stripe-test-prices.mjs [--dry-run]
import Stripe from 'stripe';
import { PROPOSED_PLANS, PLAN_LAYOUT_CATALOG_VERSION } from '../lib/plan-layout-catalog.ts';
import { garciloga360LookupKey, garciloga360PriceSpecs } from '../lib/plan-360-stripe.ts';

const dryRun = process.argv.includes('--dry-run');
const specs = garciloga360PriceSpecs(PROPOSED_PLANS);
if (dryRun) { console.log(JSON.stringify({ dryRun: true, catalog: PLAN_LAYOUT_CATALOG_VERSION, specs }, null, 2)); process.exit(0); }

const key = process.env.STRIPE_SECRET_KEY ?? '';
if (!/^(sk|rk)_test_/.test(key)) { console.log('NOT RUN: se requiere STRIPE_SECRET_KEY de Test Mode'); process.exit(0); }
const stripe = new Stripe(key);
// La llave real la inyecta el proxy: verificar el modo con la respuesta de Stripe, no con el prefijo.
const balance = await stripe.balance.retrieve();
if (balance.livemode !== false) { console.error('ABORT: la cuenta respondió livemode=true; este script solo opera en Test Mode'); process.exit(2); }

const out = [];
for (const s of specs) {
  const lookup = garciloga360LookupKey(s.plan, s.interval);
  const found = (await stripe.prices.list({ lookup_keys: [lookup], limit: 1, expand: ['data.product'] })).data[0];
  if (found) {
    if (found.livemode) throw Error('LIVE_PRICE_FOUND:' + lookup);
    if (found.unit_amount !== s.unitAmount || found.currency !== 'mxn' || found.recurring?.interval !== s.interval)
      throw Error(`PRICE_MISMATCH:${lookup} (existing ${found.unit_amount} ${found.recurring?.interval}) — no se re-precia; revisar a mano`);
    out.push({ lookup, price: found.id, status: 'exists' });
    continue;
  }
  const existingProduct = (await stripe.products.search({ query: `metadata['garciloga_360_plan']:'${s.plan}'`, limit: 1 })).data[0];
  const product = existingProduct ?? await stripe.products.create({
    name: `[TEST] Garciloga 360° ${s.name}`,
    metadata: { garciloga_360_plan: s.plan, catalog_version: PLAN_LAYOUT_CATALOG_VERSION, approval_ref: s.approvalRef },
  });
  const price = await stripe.prices.create({
    product: product.id, currency: 'mxn', unit_amount: s.unitAmount, recurring: { interval: s.interval },
    lookup_key: lookup, tax_behavior: 'exclusive',
    metadata: { garciloga_360_plan: s.plan, billing: s.billing, min_paid_seats: String(s.minSeats), catalog_version: PLAN_LAYOUT_CATALOG_VERSION, approval_ref: s.approvalRef },
  });
  out.push({ lookup, price: price.id, status: 'created' });
}
console.log(JSON.stringify({ livemode: false, catalog: PLAN_LAYOUT_CATALOG_VERSION, prices: out }, null, 2));
