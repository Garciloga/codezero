import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripeRuntimeMode,stripeTaxReady,verifiedCheckoutPrice} from '../lib/stripe-payment-gates.ts';
test('cycle 11: preview cannot accept live Stripe keys and production requires live',()=>{
 const t=['sk','test','fixture'].join('_'),l=['sk','live','fixture'].join('_');
 assert.equal(stripeRuntimeMode({STRIPE_SECRET_KEY:t,VERCEL_ENV:'preview'}),'test');
 assert.equal(stripeRuntimeMode({STRIPE_SECRET_KEY:l,VERCEL_ENV:'preview'}),null);
 assert.equal(stripeRuntimeMode({STRIPE_SECRET_KEY:t,VERCEL_ENV:'production'}),null);
 assert.equal(stripeRuntimeMode({STRIPE_SECRET_KEY:l,VERCEL_ENV:'production'}),'live');
 assert.equal(stripeRuntimeMode({STRIPE_SECRET_KEY:l,VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'sandbox'}),null);
 assert.equal(stripeRuntimeMode({STRIPE_SECRET_KEY:t,VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'sandbox'}),null);
});
test('cycle 11: tax gate and remote price contract fail closed',()=>{
 assert.equal(stripeTaxReady({}),false);
 assert.equal(stripeTaxReady({STRIPE_TAX_ENABLED:'true'}),true);
 const p={id:'price_fixture',livemode:false,active:true,currency:'mxn',type:'recurring',tax_behavior:'exclusive',unit_amount:24900,recurring:{interval:'month'}};
 assert.equal(verifiedCheckoutPrice(p,p.id,'month','test'),true);
 for(const attr of [{livemode:true},{currency:'usd'},{tax_behavior:'inclusive'},{active:false},{unit_amount:0},{recurring:{interval:'year'}}])
 assert.equal(verifiedCheckoutPrice({...p,...attr},p.id,'month','test'),false);
});
test('cycle 11: checkout requests explicit Stripe tax with required billing address and strict Origin',()=>{
 const src=readFileSync(new URL('../app/api/stripe/checkout/route.ts',import.meta.url),'utf8');
 for(const bit of ['isTrustedFinanceBrowserRequest','stripeRuntimeMode','stripeTaxReady','verifiedCheckoutPrice','automatic_tax: {enabled:true}','billing_address_collection: "required"','tax_id_collection: {enabled:true}'])
  assert.ok(src.includes(bit),bit);
});
