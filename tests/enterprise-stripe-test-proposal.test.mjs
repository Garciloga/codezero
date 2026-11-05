import test from 'node:test';
import assert from 'node:assert/strict';
import {
 assertStripeTestOnly,enterprisePriceLookup,validateEnterpriseStripeTestPrice,
 ENTERPRISE_TEST_CHECKOUT_ENABLED
} from '../lib/enterprise-stripe-test-proposal.ts';
const org='11111111-1111-4111-8111-111111111111';
const request={seats:5,base:'enterprise',bundle:'complete'};
const lookup=enterprisePriceLookup(request);
const price={id:'price_test_123',active:true,currency:'mxn',unit_amount:96000,recurring:{interval:'year',interval_count:1},lookup_key:lookup,livemode:false};
const mock=(prices)=>({prices:{async list(input){assert.deepEqual(input,{lookup_keys:[lookup],active:true,limit:2});return {data:prices};}}});
test('new enterprise checkout is hard disabled until explicit commercial approval',()=>{
 assert.equal(ENTERPRISE_TEST_CHECKOUT_ENABLED,false);
 assert.throws(()=>assertStripeTestOnly('sk_live_abc'),/ENTERPRISE_TEST_KEY_REQUIRED/);
 assert.throws(()=>assertStripeTestOnly('rk_test_abc'),/ENTERPRISE_TEST_KEY_REQUIRED/);
 assert.throws(()=>assertStripeTestOnly(undefined),/ENTERPRISE_TEST_KEY_REQUIRED/);
 assert.doesNotThrow(()=>assertStripeTestOnly('sk_test_placeholder'));
});
test('valid test annual price matches 5 x 80 MXN x 12 months, but cannot checkout',async()=>{
 const p=await validateEnterpriseStripeTestPrice({stripe:mock([price]),testSecretKey:'sk_test_placeholder',organizationId:org,request});
 assert.equal(p.quantity,5);
 assert.equal(p.annualSeatCents,96000);
 assert.equal(p.expectedAnnualTotalCents,480000);
 assert.equal(p.interval,'year');
 assert.equal(p.createsSession,false);
 assert.equal(p.grantsEntitlements,false);
 assert.equal(p.requiresCustomerConsent,true);
});
test('fail closed on missing, duplicate, live, wrong interval or wrong cents',async()=>{
 for(const prices of [[],[price,price],[{...price,livemode:true}],[{...price,unit_amount:8000}],[{...price,recurring:{interval:'month'}}],[{...price,currency:'usd'}],[{...price,active:false}]])
  await assert.rejects(validateEnterpriseStripeTestPrice({stripe:mock(prices),testSecretKey:'sk_test_placeholder',organizationId:org,request}),/TEST_PRICE_(NOT_UNIQUE|MISMATCH)/);
});
test('tenant identity must be a valid organization id',async()=>{
 await assert.rejects(validateEnterpriseStripeTestPrice({stripe:mock([price]),testSecretKey:'sk_test_placeholder',organizationId:'another-tenant',request}),/INVALID_ORGANIZATION_ID/);
});
test('lookup is canonical for module order and does not include arbitrary seat count',()=>{
 const a=enterprisePriceLookup({base:'enterprise',seats:5,modules:['finance_pro','workforce_pro']});
 const b=enterprisePriceLookup({base:'enterprise',seats:12,modules:['workforce_pro','finance_pro']});
 assert.equal(a,b);
});
