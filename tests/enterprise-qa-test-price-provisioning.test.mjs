import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 enterpriseQaTestPriceProvisioningEnabled,enterpriseQaTestAnnualPriceSpec,requireMissingEnterpriseQaPrice
} from '../lib/enterprise-qa-test-price-provisioning-policy.ts';

const qa={
 CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',VERCEL_ENV:'preview',
 NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
 CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',
 GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED:'1',
 GARCILOGA_ENTERPRISE_QUOTE_WRITES:'1',
 GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS:'1',
 GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS:'1',
 GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICES_VERIFIED:'1',
 GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICE_ON_DEMAND:'1',
 GARCILOGA_ENTERPRISE_STRIPE_TEST_PRODUCT_ID:'prod_qaexample',
 STRIPE_TEST_SECRET_KEY:'sk_test_example'
};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('price provisioning defaults off and rejects production, live keys or wrong DB',()=>{
 assert.equal(enterpriseQaTestPriceProvisioningEnabled({}),false);
 assert.equal(enterpriseQaTestPriceProvisioningEnabled(qa),true);
 for(const change of [
  {GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICE_ON_DEMAND:'0'},
  {GARCILOGA_ENTERPRISE_QUOTE_WRITES:'0'},
  {GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS:'0'},
  {GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS:'0'},
  {STRIPE_TEST_SECRET_KEY:'sk_live_never'},
  {VERCEL_ENV:'production'},
  {CODEZERO_ENVIRONMENT:'production'},
  {NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},
  {GARCILOGA_ENTERPRISE_STRIPE_TEST_PRODUCT_ID:'prod_bad/unsafe'}
 ])assert.equal(enterpriseQaTestPriceProvisioningEnabled({...qa,...change}),false);
});

test('canonical custom prices use annual MXN unit amounts, never one price per seat count',()=>{
 const a=enterpriseQaTestAnnualPriceSpec({seats:5,base:'enterprise',modules:['prisma_intelligence']});
 const b=enterpriseQaTestAnnualPriceSpec({seats:12,base:'enterprise',modules:['prisma_intelligence']});
 assert.equal(a.lookupKey,'gc_enterprise_modular_v1_enterprise_custom_prisma_intelligence_year');
 assert.equal(a.lookupKey,b.lookupKey);
 assert.equal(a.annualUnitCents,66000);
 assert.equal(a.annualTotalCents,330000);
 assert.equal(b.annualTotalCents,792000);
});

test('bundles include covered modules once and enforce the 80-peso cap',()=>{
 const a=enterpriseQaTestAnnualPriceSpec({seats:5,base:'enterprise',bundle:'workforce',
  modules:['workforce_pro','prisma_intelligence']});
 assert.equal(a.annualUnitCents,75600);
 assert.equal(a.annualTotalCents,378000);
 const b=enterpriseQaTestAnnualPriceSpec({seats:5,base:'enterprise',bundle:'complete',
  modules:['nara_copilot','finance_pro']});
 assert.equal(b.annualUnitCents,96000);
 assert.equal(b.annualTotalCents,480000);
 assert.throws(()=>enterpriseQaTestAnnualPriceSpec({seats:4,base:'enterprise'}),/MIN_FIVE_SEATS/);
});


test('missing price is the only provisioning case: duplicates fail closed',()=>{
 assert.doesNotThrow(()=>requireMissingEnterpriseQaPrice(0));
 for(const count of [1,2,-1,1.5,Number.NaN,Number.POSITIVE_INFINITY])
  assert.throws(()=>requireMissingEnterpriseQaPrice(count),/TEST_PRICE_NOT_UNIQUE/);
 const impl=read('lib/enterprise-qa-test-price-provisioning-server.ts');
 assert.match(impl,/stripe\.prices\.list\(\{lookup_keys:\[spec\.lookupKey\],active:true,limit:2\}\)/);
 assert.match(impl,/requireMissingEnterpriseQaPrice\(existing\.data\.length\)/);
 assert.ok(impl.indexOf('requireMissingEnterpriseQaPrice(existing.data.length)')<
   impl.indexOf('await stripe.prices.create('));
});

test('server requires approved unexpired quote and exact test-only QA product',()=>{
 const impl=read('lib/enterprise-qa-test-price-provisioning-server.ts');
 const checkout=read('lib/enterprise-stripe-test-checkout-server.ts');
 assert.match(impl,/quote\.state!=='owner_approved'/);
 assert.match(impl,/expires<=Date\.now\(\)/);
 assert.match(impl,/quote\.organizationId!==organizationId/);
 assert.match(impl,/quote\.revision!==expectedRevision/);
 assert.match(impl,/spec\.annualTotalCents!==quote\.annualPrepayCents/);
 assert.match(impl,/product\.livemode/);
 assert.match(impl,/product\.metadata\?\.scope!=='qa_only'/);
 assert.match(impl,/product\.metadata\?\.commercial_status!=='unapproved_proposal'/);
 assert.match(impl,/idempotencyKey/);
 assert.match(impl,/return validateEnterpriseStripeTestPrice\(/);
 assert.match(checkout,/requireEnterpriseNoLegacyDoubleCharge\(args\.organizationId\)/);
 assert.match(checkout,/quote\.state!=='owner_approved'/);
 assert.match(checkout,/provisionEnterpriseStripeTestPrice\(/);
 assert.doesNotMatch(impl,/subscriptions\.create|checkout\.sessions\.create|organization_module_entitlements|sk_live_|commercial_apply_stripe_item/);
});
