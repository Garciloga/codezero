import 'server-only';
import {liveBillingEnabled,liveStripe,liveTaxReady,assertMode} from './live.ts';
import type {createAdminSupabase} from '../../admin';
import { session,assertFinanceClient } from './server';
import { subscriptionQuote } from './domain.ts';
import { type Plan, type Channel } from './catalog.ts';
import { assertTest, talentPrice, testStripe, testCustomer } from './stripe-adapter.ts';

async function enterpriseActive(org: string) {
  // Reuse the existing education subscription, read-only. Never alter its prices or status.
  const { db } = await session(org);
  const r = await db.from('organization_contracts').select('plan_name,active,valid_until').eq('organization_id', org).maybeSingle();
  if (r.error) return false;
  return r.data?.plan_name === 'enterprise' && r.data?.active === true && Date.parse(r.data.valid_until) > Date.now();
}
export async function checkout(org: string, clientId: string, plan: Plan, channel: Channel, interval: 'month' | 'year') {
  const { db } = await session(org, true);
  await assertFinanceClient(org,clientId);
  return createSubscriptionCheckout(db,org,clientId,plan,channel,interval,channel==='enterprise'?await enterpriseActive(org):false);
}
export async function createSubscriptionCheckout(db:ReturnType<typeof createAdminSupabase>,org:string,clientId:string,plan:Plan,channel:Channel,interval:'month'|'year',enterprise:boolean){
  const live=liveBillingEnabled(),stripe=live?liveStripe():testStripe();
  subscriptionQuote(plan,channel,interval,enterprise);
  if(live)await liveTaxReady(stripe);
  const mapping = await db.from('talent_finance_customers').select('*').eq('organization_id', org).eq('client_id', clientId).single();
  if (mapping.error) throw Error('CUSTOMER_NOT_BOUND');
  await testCustomer(stripe, mapping.data.stripe_customer_id,live);
  const price = await talentPrice(stripe, plan, channel, interval,live);
  const existing = await db.from('talent_finance_subscriptions').select('*').eq('organization_id', org).maybeSingle();
  if (existing.error) throw Error('SUBSCRIPTION_LOOKUP_FAILED');
  if (existing.data?.stripe_subscription_id) throw Error('SUBSCRIPTION_ALREADY_EXISTS');
  if (existing.data?.checkout_id) {
    const old = await stripe.checkout.sessions.retrieve(existing.data.checkout_id); assertMode(old,live);
    if (old.status === 'open') return { url: old.url };
    throw Error('CHECKOUT_RECONCILIATION_REQUIRED');
  }
  if (existing.data && (existing.data.price_id !== price.id || Date.now() - Date.parse(existing.data.started_at) > 23 * 3600000)) throw Error('CHECKOUT_MANUAL_RECOVERY_REQUIRED');
  const reserved = await db.from('talent_finance_subscriptions').upsert({ organization_id: org, client_id: clientId, plan, channel, interval, price_id: price.id, stripe_customer_id: mapping.data.stripe_customer_id }, { onConflict: 'organization_id', ignoreDuplicates: true });
  if (reserved.error) throw Error('SUBSCRIPTION_RESERVE_FAILED');
  const persisted = await db.from('talent_finance_subscriptions').select('*').eq('organization_id', org).single();
  if (persisted.error || persisted.data.price_id !== price.id || persisted.data.client_id !== clientId) throw Error('SUBSCRIPTION_CONFLICT');
  const appUrl = live?'https://garciloga.com':process.env.STRIPE_TEST_APP_URL;
  if (!appUrl || !/^https?:\/\//.test(appUrl)) throw Error('TEST_APP_URL_REQUIRED');
  const origin = new URL(appUrl).origin;
  const label = persisted.data.integration_label;
  const taxBps = live?0:Number(process.env.TALENT_SUBSCRIPTION_TEST_TAX_BPS);
  if (!Number.isInteger(taxBps) || taxBps < 0 || taxBps > 10000) throw Error('SUBSCRIPTION_TEST_TAX_CONFIG_REQUIRED');
  const taxRateId = process.env.TALENT_SUBSCRIPTION_TEST_TAX_RATE_ID;
  if (taxBps) {
    if (!taxRateId) throw Error('SUBSCRIPTION_TEST_TAX_RATE_REQUIRED');
    const rate = await stripe.taxRates.retrieve(taxRateId); assertTest(rate);
    if (rate.inclusive || !rate.active || rate.percentage !== taxBps / 100) throw Error('SUBSCRIPTION_TEST_TAX_MISMATCH');
  }
  const result = await stripe.checkout.sessions.create({ customer: mapping.data.stripe_customer_id, mode: 'subscription', ...(live?{automatic_tax:{enabled:true},billing_address_collection:'required',customer_update:{address:'auto'},tax_id_collection:{enabled:true}}:{}), line_items: [{ price: price.id, quantity: 1 }], success_url: live?`${origin}/talent/planes?result=pending`:`${origin}/talent/finance?organization=${org}`, cancel_url: live?`${origin}/talent/planes?result=cancelled`:`${origin}/talent/finance?organization=${org}`, integration_identifier: label, subscription_data: { metadata: { family: 'talent' }, ...(taxBps ? { default_tax_rates: [taxRateId!] } : {}) } }, { idempotencyKey: `talent:${org}:checkout:${persisted.data.started_at}` });
  assertMode(result,live);
  const r = await db.from('talent_finance_subscriptions').update({ checkout_id: result.id }).eq('organization_id', org);
  if (r.error) throw Error('CHECKOUT_SAVE_FAILED');
  return { url: result.url };
}
export async function changeSubscription(org: string, action: 'cancel' | 'resume' | 'preview' | 'change', plan?: Plan, interval?: 'month' | 'year', prorationDate?: number) {
  const { db } = await session(org, true),live=liveBillingEnabled(),stripe=live?liveStripe():testStripe();
  const r = await db.from('talent_finance_subscriptions').select('*').eq('organization_id', org).single();
  if (r.error || !r.data.stripe_subscription_id) throw Error('SUBSCRIPTION_NOT_FOUND');
  await assertFinanceClient(org,r.data.client_id);
  const sub = await stripe.subscriptions.retrieve(r.data.stripe_subscription_id); assertMode(sub,live);
  if (sub.items.data.length !== 1) throw Error('SUBSCRIPTION_REVIEW_REQUIRED');
  if (action === 'cancel' || action === 'resume') {
    const updated = await stripe.subscriptions.update(sub.id, { cancel_at_period_end: action === 'cancel', proration_behavior: 'none' });
    return { status: updated.status, cancelAtPeriodEnd: updated.cancel_at_period_end };
  }
  if (!plan || !interval) throw Error('PLAN_REQUIRED');
  if (r.data.channel === 'enterprise' && !await enterpriseActive(org)) throw Error('ENTERPRISE_REQUIRED');
  const price = await talentPrice(stripe, plan, r.data.channel, interval,live);
  const when = prorationDate ?? Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(when) || Math.abs(when - Date.now() / 1000) > 600) throw Error('PRORATION_PREVIEW_EXPIRED');
  const details = { items: [{ id: sub.items.data[0].id, price: price.id }], proration_date: when, proration_behavior: 'create_prorations' as const };
  if (action === 'preview') {
    const invoice = await stripe.invoices.createPreview({ customer: r.data.stripe_customer_id, subscription: sub.id, subscription_details: details });
    assertMode(invoice,live); return { amountDue: invoice.amount_due, currency: invoice.currency, prorationDate: when };
  }
  if (!prorationDate) throw Error('PRORATION_PREVIEW_REQUIRED');
  const updated = await stripe.subscriptions.update(sub.id, { ...details, payment_behavior: 'pending_if_incomplete' }, { idempotencyKey: `talent:${sub.id}:${price.id}:${when}` });
  return { status: updated.status, pending: !!updated.pending_update };
}
