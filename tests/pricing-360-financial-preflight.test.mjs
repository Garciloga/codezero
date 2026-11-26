import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildTestPriceManifest,qaFinancialBoundary,verifyTestPrice,verifyManifestReadback,validateQaOrder} from '../lib/commercial/pricing-360-financial-preflight.mjs';
const catalog=JSON.parse(readFileSync(new URL('../lib/commercial/pricing-360-v2.json',import.meta.url),'utf8'));
const manifest=buildTestPriceManifest(catalog);
const bind=[{"price":{"id":"price_test0","active":true,"livemode":false,"product":"prod_essential","lookup_key":"gc_360_v2_essential_mxn_month","currency":"mxn","unit_amount":7375,"type":"recurring","billing_scheme":"per_unit","recurring":{"interval":"month","interval_count":1,"usage_type":"licensed"},"tax_behavior":"exclusive","metadata":{"catalog_version":"2026-11-26-v2","plan_key":"essential","scope":"garciloga_pricing_v2_test"}},"product":{"id":"prod_essential","active":true,"livemode":false,"metadata":{"catalog_version":"2026-11-26-v2","scope":"garciloga_pricing_v2_test","product_key":"gc_360_v2_essential"}}},{"price":{"id":"price_test1","active":true,"livemode":false,"product":"prod_essential","lookup_key":"gc_360_v2_essential_mxn_year","currency":"mxn","unit_amount":70800,"type":"recurring","billing_scheme":"per_unit","recurring":{"interval":"year","interval_count":1,"usage_type":"licensed"},"tax_behavior":"exclusive","metadata":{"catalog_version":"2026-11-26-v2","plan_key":"essential","scope":"garciloga_pricing_v2_test"}},"product":{"id":"prod_essential","active":true,"livemode":false,"metadata":{"catalog_version":"2026-11-26-v2","scope":"garciloga_pricing_v2_test","product_key":"gc_360_v2_essential"}}},{"price":{"id":"price_test2","active":true,"livemode":false,"product":"prod_professional","lookup_key":"gc_360_v2_professional_mxn_month","currency":"mxn","unit_amount":12375,"type":"recurring","billing_scheme":"per_unit","recurring":{"interval":"month","interval_count":1,"usage_type":"licensed"},"tax_behavior":"exclusive","metadata":{"catalog_version":"2026-11-26-v2","plan_key":"professional","scope":"garciloga_pricing_v2_test"}},"product":{"id":"prod_professional","active":true,"livemode":false,"metadata":{"catalog_version":"2026-11-26-v2","scope":"garciloga_pricing_v2_test","product_key":"gc_360_v2_professional"}}},{"price":{"id":"price_test3","active":true,"livemode":false,"product":"prod_professional","lookup_key":"gc_360_v2_professional_mxn_year","currency":"mxn","unit_amount":118800,"type":"recurring","billing_scheme":"per_unit","recurring":{"interval":"year","interval_count":1,"usage_type":"licensed"},"tax_behavior":"exclusive","metadata":{"catalog_version":"2026-11-26-v2","plan_key":"professional","scope":"garciloga_pricing_v2_test"}},"product":{"id":"prod_professional","active":true,"livemode":false,"metadata":{"catalog_version":"2026-11-26-v2","scope":"garciloga_pricing_v2_test","product_key":"gc_360_v2_professional"}}},{"price":{"id":"price_test4","active":true,"livemode":false,"product":"prod_360","lookup_key":"gc_360_v2_360_mxn_month","currency":"mxn","unit_amount":18625,"type":"recurring","billing_scheme":"per_unit","recurring":{"interval":"month","interval_count":1,"usage_type":"licensed"},"tax_behavior":"exclusive","metadata":{"catalog_version":"2026-11-26-v2","plan_key":"360","scope":"garciloga_pricing_v2_test"}},"product":{"id":"prod_360","active":true,"livemode":false,"metadata":{"catalog_version":"2026-11-26-v2","scope":"garciloga_pricing_v2_test","product_key":"gc_360_v2_360"}}},{"price":{"id":"price_test5","active":true,"livemode":false,"product":"prod_360","lookup_key":"gc_360_v2_360_mxn_year","currency":"mxn","unit_amount":178800,"type":"recurring","billing_scheme":"per_unit","recurring":{"interval":"year","interval_count":1,"usage_type":"licensed"},"tax_behavior":"exclusive","metadata":{"catalog_version":"2026-11-26-v2","plan_key":"360","scope":"garciloga_pricing_v2_test"}},"product":{"id":"prod_360","active":true,"livemode":false,"metadata":{"catalog_version":"2026-11-26-v2","scope":"garciloga_pricing_v2_test","product_key":"gc_360_v2_360"}}}];
const env={"CODEZERO_ENVIRONMENT":"sandbox","CODEZERO_WORKSPACE_SANDBOX":"1","CODEZERO_SANDBOX_PROJECT_REF":"lfbviwinvgcydgcpfezp","VERCEL_ENV":"preview","NEXT_PUBLIC_SUPABASE_URL":"https://lfbviwinvgcydgcpfezp.supabase.co","GARCILOGA_PRICING_V2_QA":"1","STRIPE_TEST_SECRET_KEY":"sk_test_fixture"};
const ev={"qaBoundary":true,"managerVerified":true,"internalOrganization":false,"noExistingSubscriptionOrContract":true,"readbackVerified":true};
const req={"catalogVersion":"2026-11-26-v2","currency":"mxn","plan":"360","interval":"year","seats":5};
test('six versioned MXN prices, exact amounts and no checkout',()=>{
 assert.equal(manifest.length,6);
 assert.equal(new Set(manifest.map(m=>m.lookupKey)).size,6);
 assert.equal(manifest.find(m=>m.plan==='360'&&m.interval==='year').unitAmountCents,178800);
 assert.deepEqual(manifest.filter(m=>m.interval==='month').map(m=>m.unitAmountCents),[7375,12375,18625]);
 assert.ok(manifest.every(m=>!['free','enterprise'].includes(m.plan)&&!m.canPurchase));
});
test('QA exact project, opt-in and test key only',()=>{
 assert.equal(qaFinancialBoundary(env),true);
 for(const changes of [{VERCEL_ENV:'production'},{NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},{STRIPE_TEST_SECRET_KEY:'sk_live_fixture'},{GARCILOGA_PRICING_V2_QA:'0'}])assert.equal(qaFinancialBoundary({...env,...changes}),false);
});
test('provider readback is fail-closed',()=>{
 assert.equal(verifyManifestReadback(manifest,bind).ok,true);
 assert.equal(verifyManifestReadback(manifest,bind.slice(1)).ok,false);
 assert.equal(verifyManifestReadback(manifest,[...bind,bind[0]]).ok,false);
 for(const changes of [{livemode:true},{tax_behavior:'inclusive'},{unit_amount:1},{product:'prod_other'},{recurring:{...bind[0].price.recurring,interval_count:2}},{metadata:{}}])assert.equal(verifyTestPrice(manifest[0],{...bind[0].price,...changes},bind[0].product).ok,false);
});
test('request preflight never authorizes charging or activation',()=>{
 const o=validateQaOrder(manifest,req,ev);
 assert.equal(o.baseIntervalCents,894000);
 assert.equal(o.canPurchase,false);assert.equal(o.grantsEntitlements,false);
 for(const changes of [{amountCents:1},{modules:['screening']},{plan:'free'},{plan:'enterprise'},{seats:1000}])assert.throws(()=>validateQaOrder(manifest,{...req,...changes},ev));
 for(const changes of [{noExistingSubscriptionOrContract:false},{internalOrganization:true},{managerVerified:false},{readbackVerified:false}])assert.throws(()=>validateQaOrder(manifest,req,{...ev,...changes}));
});
