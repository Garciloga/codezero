import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {enterpriseLiveCheckoutSelection} from '../lib/enterprise-live-checkout-policy.ts';
import {ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE,ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS}
 from '../lib/enterprise-modular-live-stripe-preflight.ts';
import {enterprisePaidTermValid} from '../lib/enterprise-live-term-policy.ts';
import {enterpriseModularLiveWebhooksEnabled,enterpriseModularLivePaymentsEnabled} from '../lib/enterprise-modular-live-stripe-preflight.ts';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const month=ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE;

test('base monthly SKU is exactly 40 MXN per seat with a minimum of five',()=>{
 assert.equal(month.unitSeatCents,4000);
 assert.equal(month.priceId,'price_1UYzDR2M1CexOW4yUpUhuXGx');
 assert.equal(month.lookupKey,'gc_enterprise_modular_v1_enterprise_custom_none_month');
 const selected=enterpriseLiveCheckoutSelection({sku:month.priceId,seats:5});
 assert.equal(selected.interval,'month');
 assert.equal(selected.unitAmountCents,4000);
 assert.equal(selected.subtotalCents,20000);
 assert.equal(selected.quantity,5);
 assert.throws(()=>enterpriseLiveCheckoutSelection({sku:month.priceId,seats:4}));
 assert.throws(()=>enterpriseLiveCheckoutSelection({sku:month.priceId,seats:5.5}));
 assert.throws(()=>enterpriseLiveCheckoutSelection({sku:month.priceId,seats:1001}));
});
test('annual SKU amounts remain unchanged and cannot be swapped for monthly',()=>{
 const yearly=enterpriseLiveCheckoutSelection({sku:ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS[2].priceId,seats:5});
 assert.equal(yearly.interval,'year');
 assert.equal(yearly.unitAmountCents,48000);
 assert.equal(yearly.subtotalCents,240000);
 assert.notEqual(yearly.lookupKey,month.lookupKey);
});
test('invoice term verifier accepts exact monthly and annual periods only',()=>{
 const now=1800000000;
 const after=(days)=>now+days*86400;
 assert.equal(enterprisePaidTermValid(now-5,after(28),'month',now),true);
 assert.equal(enterprisePaidTermValid(now-5,after(365),'year',now),true);
 assert.equal(enterprisePaidTermValid(now-5,after(365),'month',now),false);
 assert.equal(enterprisePaidTermValid(now-5,after(28),'year',now),false);
 assert.equal(enterprisePaidTermValid(now-5,after(33),'month',now),false);
 assert.equal(enterprisePaidTermValid(now-5,after(25),'month',now),false);
 assert.equal(enterprisePaidTermValid(now-5,now,'month',now),false);
 assert.equal(enterprisePaidTermValid(undefined,after(28),'month',now),false);
});
test('live checkout and signed webhook bind the price and cadence to order and subscription',()=>{
 const checkout=read('lib/enterprise-live-checkout-server.ts');
 const webhook=read('lib/enterprise-live-webhook-server.ts');
 const sql=read('supabase/migrations/20261110010000_enterprise_live_monthly_billing.sql');
 assert.match(checkout,/price\.recurring\?\.interval!==selection\.interval/);
 assert.match(checkout,/billing_interval:selection\.interval/);
 assert.match(checkout,/period_subtotal_cents:String\(selection\.subtotalCents\)/);
 assert.match(webhook,/period_subtotal_cents:subtotalText/);
 assert.match(webhook,/order\.billing_interval!==validated\.interval/);
 assert.match(webhook,/price\.recurring\?\.interval!==validated\.interval/);
 assert.match(webhook,/enterprisePaidTermValid\(start,until,validated\.interval/);
 assert.match(sql,/enterprise_live_order_billing_sku_match/);
 assert.match(sql,/enterprise_live_month_receipt_bound/);
 assert.match(sql,/INVALID_MONTHLY_PAID_TERM/);
 assert.match(sql,/enterprise_live_sku_certifications/);
 assert.match(sql,/on conflict\(sku_key\) do nothing/);
 assert.doesNotMatch(sql,/insert into public\.enterprise_live_license_grants/);
 assert.doesNotMatch(sql,/certified\s*=\s*true/);
});

test('paid renewals remain independently processable when new checkout sales are disabled',()=>{
 const prod={
  CODEZERO_WORKSPACE_PRODUCTION:'1',CODEZERO_ENVIRONMENT:'production',
  VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
  GARCILOGA_ENTERPRISE_MODULAR_LIVE_WEBHOOK_VERIFIED:'1',
  GARCILOGA_ENTERPRISE_MODULAR_LIVE_SCHEMA_VERIFIED:'1',
  GARCILOGA_ENTERPRISE_MODULAR_LIVE_ENTITLEMENTS_VERIFIED:'1',
  STRIPE_SECRET_KEY:'sk_live_synthetic'
 };
 assert.equal(enterpriseModularLiveWebhooksEnabled(prod),true);
 assert.equal(enterpriseModularLivePaymentsEnabled(prod),false);
 assert.equal(enterpriseModularLivePaymentsEnabled({...prod,GARCILOGA_ENTERPRISE_MODULAR_LIVE_CHECKOUT:'1'}),false);
 assert.equal(enterpriseModularLivePaymentsEnabled({
  ...prod,GARCILOGA_ENTERPRISE_MODULAR_LIVE_CHECKOUT:'1',
  GARCILOGA_ENTERPRISE_MODULAR_CERTIFIED_SKU_RELEASE:'1'
 }),true);
 assert.equal(enterpriseModularLiveWebhooksEnabled({...prod,STRIPE_SECRET_KEY:'sk_test_unsafe'}),false);
});
