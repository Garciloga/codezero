import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 ENTERPRISE_MODULAR_LIVE_PRODUCT_ID,ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS,
 enterpriseLiveCatalogQuotes,auditStagedEnterpriseLivePrice,
 enterpriseLiveReleaseBlockers,enterpriseModularLivePaymentsEnabled
} from '../lib/enterprise-modular-live-stripe-preflight.ts';

const prod={
 CODEZERO_WORKSPACE_PRODUCTION:'1',CODEZERO_ENVIRONMENT:'production',VERCEL_ENV:'production',
 NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_CHECKOUT:'1',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_WEBHOOK_VERIFIED:'1',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_SCHEMA_VERIFIED:'1',
 GARCILOGA_ENTERPRISE_MODULAR_LIVE_ENTITLEMENTS_VERIFIED:'1',
 STRIPE_SECRET_KEY:'sk_live_synthetic'
};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('all seven Stripe LIVE SKUs match the quote engine and unique canonical lookup keys',()=>{
 const quotes=enterpriseLiveCatalogQuotes();
 assert.equal(quotes.length,7);
 assert.equal(new Set(quotes.map(q=>q.lookupKey)).size,7);
 assert.equal(new Set(quotes.map(q=>q.priceId)).size,7);
 assert.deepEqual(quotes.map(q=>q.annualSeatCents),[24000,36000,48000,57600,69600,81600,96000]);
 assert.deepEqual(quotes.map(q=>q.annualMinimumCents),[120000,180000,240000,288000,348000,408000,480000]);
 assert.equal(ENTERPRISE_MODULAR_LIVE_PRODUCT_ID,'prod_VZwf4aZhU93GD3');
});

test('staged LIVE prices must be inert annual SaaS MXN prices until checkout and fulfillment exist',()=>{
 const sku=ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS[2];
 const snapshot={id:sku.priceId,active:false,livemode:true,
  product:ENTERPRISE_MODULAR_LIVE_PRODUCT_ID,lookup_key:enterpriseLiveCatalogQuotes()[2].lookupKey,
  currency:'mxn',unit_amount:48000,tax_behavior:'exclusive',
  recurring:{interval:'year',interval_count:1,usage_type:'licensed'}};
 assert.deepEqual(auditStagedEnterpriseLivePrice(sku,snapshot),[]);
 assert.ok(auditStagedEnterpriseLivePrice(sku,{...snapshot,active:true}).includes('LIVE_PRICE_PREMATURELY_ACTIVE'));
 assert.ok(auditStagedEnterpriseLivePrice(sku,{...snapshot,livemode:false}).includes('LIVE_PRICE_TEST_MODE'));
 assert.ok(auditStagedEnterpriseLivePrice(sku,{...snapshot,unit_amount:50000}).includes('LIVE_PRICE_AMOUNT_MISMATCH'));
 assert.ok(auditStagedEnterpriseLivePrice(sku,{...snapshot,recurring:{interval:'month'}}).includes('LIVE_PRICE_INTERVAL_MISMATCH'));
 assert.ok(auditStagedEnterpriseLivePrice(sku,{...snapshot,tax_behavior:'inclusive'}).includes('LIVE_PRICE_TAX_BEHAVIOR_MISMATCH'));
 assert.deepEqual(auditStagedEnterpriseLivePrice(sku,null),['LIVE_PRICE_MISSING']);
});

test('live payments cannot be switched on by environment variables alone',()=>{
 const blockers=enterpriseLiveReleaseBlockers();
 assert.deepEqual(blockers.missingInventory,['harkat_commercial','finance_pro','nara_copilot']);
 assert.equal(blockers.unverifiedModules.length,6);
 assert.equal(blockers.missingPaidInvoicePersistence,false);
 assert.equal(blockers.missingEntitlementReconciliation,false);
 assert.equal(blockers.missingProductionQuoteStorage,false);
 assert.equal(enterpriseModularLivePaymentsEnabled(prod),false);
 assert.equal(enterpriseModularLivePaymentsEnabled({...prod,VERCEL_ENV:'preview'}),false);
 assert.equal(enterpriseModularLivePaymentsEnabled({...prod,STRIPE_SECRET_KEY:'sk_test_never'}),false);
 assert.equal(enterpriseModularLivePaymentsEnabled({...prod,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co'}),false);
});

test('commercial checkout and Stripe webhook are not silently redirected into the draft catalog',()=>{
 const commercial=read('lib/commercial-billing-server.ts');
 const checkout=read('app/api/commercial/checkout/route.ts');
 const webhook=read('app/api/stripe/webhook/route.ts');
 assert.ok(commercial.includes('COMMERCIAL_BILLING_VERSION = "commercial-v1"'));
 assert.ok(checkout.includes('createCommercialCheckout'));
 assert.ok(webhook.includes('syncCommercialEvent'));
 assert.doesNotMatch(checkout,/enterprise-modular-live-stripe-preflight/);
 assert.ok(webhook.includes('enterpriseModularLiveWebhooksEnabled()'));
 assert.ok(webhook.includes('handleEnterpriseLiveStripeEvent(stripe,admin,event)'));
 assert.ok(webhook.includes('syncCommercialEvent(stripe,admin,event)'));
});
