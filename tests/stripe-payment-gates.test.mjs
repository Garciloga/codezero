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

test('cycle 16: remote monthly Stripe price must match approved plan, annual fails closed without approval',async()=>{
 const {approvedCheckoutAmount}=await import('../lib/stripe-payment-gates.ts');
 assert.equal(approvedCheckoutAmount(24900,24900,'month'),true);
 for(const amount of [25000,0,-10,null,24900.5])
  assert.equal(approvedCheckoutAmount(amount,24900,'month'),false);
 assert.equal(approvedCheckoutAmount(24900,null,'month'),false);
 assert.equal(approvedCheckoutAmount(250000,24900,'year'),false);
 assert.equal(approvedCheckoutAmount(250000,24900,'year'),false);
});
test('cycle 16: Checkout requires database price comparison before creating any session',()=>{
 const source=readFileSync(new URL('../app/api/stripe/checkout/route.ts',import.meta.url),'utf8');
 assert.ok(source.includes('.from("plans")'));
 assert.ok(source.includes('PLAN_PRICE_MISMATCH'));
 assert.ok(source.indexOf('approvedCheckoutAmount(')<source.indexOf('stripe.checkout.sessions.create'));
});

test('cycle 16: server also matches approved plan Stripe ID before creating a subscription',()=>{
 const code=readFileSync(new URL('../app/api/stripe/checkout/route.ts',import.meta.url),'utf8');
 assert.ok(code.includes('approvedPlan.stripe_price_id!==price'));
 assert.ok(code.includes('stripePriceAmount,approvedPlan.price_monthly_cents,interval'));
});

test('cycle 35: active MX tax registration verified against Stripe mode and dates',async()=>{
 const {hasActiveMexicoTaxRegistration}=await import('../lib/stripe-payment-gates.ts');
 const active={country:'MX',status:'active',livemode:false,active_from:1000,expires_at:null};
 assert.equal(hasActiveMexicoTaxRegistration([active],false,'test',2000),true);
 assert.equal(hasActiveMexicoTaxRegistration([],false,'test',2000),false);
 assert.equal(hasActiveMexicoTaxRegistration([active],true,'test',2000),false);
 assert.equal(hasActiveMexicoTaxRegistration([active],false,'live',2000),false);
 assert.equal(hasActiveMexicoTaxRegistration([{...active,country:'US'}],false,'test',2000),false);
 assert.equal(hasActiveMexicoTaxRegistration([{...active,expires_at:1999}],false,'test',2000),false);
 assert.equal(hasActiveMexicoTaxRegistration([{...active,status:'expired'}],false,'test',2000),false);
});
test('cycle 35: Stripe Tax checked before new Checkout but after subscription portal',()=>{
 const src=readFileSync(new URL('../app/api/stripe/checkout/route.ts',import.meta.url),'utf8');
 assert.ok(src.indexOf('stripe.billingPortal.sessions.create')<src.indexOf('stripe.tax.registrations.list'));
 assert.ok(src.indexOf('hasActiveMexicoTaxRegistration(')<src.indexOf('stripe.checkout.sessions.create'));
 assert.ok(src.includes('MX_TAX_REGISTRATION_REQUIRED'));
});
