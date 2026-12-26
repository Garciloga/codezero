import Stripe from 'stripe';
import {assertMode} from './live.ts';
import { stripeCatalog, type Plan, type Channel, subscriptionPrice } from './catalog.ts';
import { balanceRow } from '../../stripe-reconciliation.ts';

export function testStripe(env: NodeJS.ProcessEnv = process.env) {
  const key = env.STRIPE_TEST_SECRET_KEY;
  if (!key || !/^(sk|rk)_test_[A-Za-z0-9]+$/.test(key)) throw Error('TALENT_STRIPE_TEST_UNAVAILABLE');
  return new Stripe(key, { maxNetworkRetries: 2 });
}
export function assertTest(value: { livemode?: boolean }) { if (value.livemode !== false) throw Error('LIVE_RESOURCE_REJECTED'); }
export async function testCustomer(stripe: Stripe, id: string, live=false) {
  const c = await stripe.customers.retrieve(id);
  if (c.deleted) throw Error('CUSTOMER_DELETED');
  assertMode(c,live); return c;
}
export async function provisionTestCatalog(stripe: Stripe) {
  const result: Record<string, string> = {};
  for (const product of stripeCatalog()) {
    // Deterministic test Product IDs make the operation recoverable beyond Stripe's 24h key retention.
    const id = `prod_${product.key}_v20261102`;
    let p: Stripe.Product;
    try { p = await stripe.products.retrieve(id); }
    catch (e) { if (!(e instanceof Stripe.errors.StripeInvalidRequestError) || e.code !== 'resource_missing') throw e;
      p = await stripe.products.create({ id, name: product.name, metadata: { family: 'talent', catalog: '2026-11-02' } }, { idempotencyKey: id }); }
    assertTest(p);
    for (const price of product.prices) {
      const found = await stripe.prices.list({ lookup_keys: [price.key], limit: 2 });
      let v = found.data[0];
      if (!v) v = await stripe.prices.create({ product: p.id, lookup_key: price.key, currency: price.currency, unit_amount: price.unit_amount, recurring: { interval: price.interval }, tax_behavior: 'exclusive' }, { idempotencyKey: `${price.key}_v20261102` });
      assertTest(v);
      if (v.unit_amount !== price.unit_amount || v.product !== p.id || v.currency !== 'mxn' || v.recurring?.interval !== price.interval || !v.active) throw Error('TEST_CATALOG_DRIFT');
      result[price.key] = v.id;
    }
  }
  return result;
}
export async function talentPrice(stripe: Stripe, plan: Plan, channel: Channel, interval: 'month' | 'year', live=false) {
  const key = `talent_${channel}_${plan}_${interval}`;
  const list = await stripe.prices.list({ lookup_keys: [key], limit: 2, expand: ['data.product'] });
  const price = list.data[0];
  if (!price) throw Error('TEST_PRICE_NOT_PROVISIONED');
  assertMode(price,live);
  const product = price.product;
  if (typeof product === 'string' || product.deleted || product.metadata.family !== 'talent' || price.currency !== 'mxn' || price.unit_amount !== subscriptionPrice(plan, channel, interval) || price.recurring?.interval !== interval || !price.active || price.tax_behavior !== 'exclusive') throw Error('TEST_PRICE_MISMATCH');
  return price;
}
export async function draftInvoice(stripe: Stripe, args: { customer: string; key: string; net: number; taxBps: number; taxCents: number; description: string }) {
  await testCustomer(stripe, args.customer);
  const invoice = await stripe.invoices.create({ customer: args.customer, collection_method: 'send_invoice', days_until_due: 10, auto_advance: false, pending_invoice_items_behavior: 'exclude', metadata: { family: 'talent', operation: args.key } }, { idempotencyKey: `${args.key}:invoice` });
  assertTest(invoice);
  await stripe.invoiceItems.create({ customer: args.customer, invoice: invoice.id, currency: 'mxn', amount: args.net, description: args.description }, { idempotencyKey: `${args.key}:line` });
  // Explicit tax amounts preserve the final milestone's cent adjustment. Never enable automatic_tax.
  const lines = await stripe.invoices.listLineItems(invoice.id, { limit: 2 });
  if (lines.data.length !== 1) throw Error('INVOICE_LINES_REVIEW');
  if (args.taxBps) await stripe.invoices.updateLineItem(invoice.id, lines.data[0].id, { tax_amounts: [{ amount: args.taxCents, taxable_amount: args.net, tax_rate_data: { display_name: 'IVA', country: 'MX', inclusive: false, percentage: args.taxBps / 100 } }] }, { idempotencyKey: `${args.key}:tax` });
  return stripe.invoices.retrieve(invoice.id);
}
export async function reconciliationRow(stripe: Stripe, paymentIntentId: string, live=false) {
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge.balance_transaction'] }); assertMode(intent,live);
  const charge = intent.latest_charge;
  if (!charge || typeof charge === 'string') return null;
  const balance = charge.balance_transaction;
  return balance && typeof balance !== 'string' ? balanceRow(balance) : null;
}
