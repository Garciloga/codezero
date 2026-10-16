import test from "node:test";import assert from "node:assert/strict";
import {stripeTestReadiness} from "../lib/stripe-test-readiness.ts";
// Synthetic identifiers are composed at runtime; never embed API-key-shaped strings in Git.
const secretField=["STRIPE_TEST","SECRET_KEY"].join("_");
const webhookField=["STRIPE_TEST","WEBHOOK_SECRET"].join("_");
const fixture={[secretField]:["sk","test","fixture"].join("_"),[webhookField]:["whsec","fixture"].join("_"),STRIPE_TEST_STARTER_PRICE_ID:"price_teststarter",STRIPE_TEST_PRO_PRICE_ID:"price_testpro",STRIPE_TEST_APP_URL:"http://127.0.0.1:3000"};
test("billing test readiness fails closed without standalone test credentials",()=>{
 assert.equal(stripeTestReadiness({}).ready,false);
 assert.equal(stripeTestReadiness({...fixture,[secretField]:["sk","live","fixture"].join("_")}).ready,false);
 assert.equal(stripeTestReadiness({...fixture,STRIPE_TEST_PRO_PRICE_ID:""}).ready,false);
});
test("separate test credentials allow configuration checks without contacting Stripe",()=>{
 const r=stripeTestReadiness(fixture);assert.equal(r.ready,true);assert.deepEqual(r.missing,[]);
});

test("test-mode price identifiers must be distinct and callback URLs safe",()=>{
 assert.equal(stripeTestReadiness({...fixture,STRIPE_TEST_PRO_PRICE_ID:fixture.STRIPE_TEST_STARTER_PRICE_ID}).ready,false);
 assert.equal(stripeTestReadiness({...fixture,STRIPE_TEST_APP_URL:"http://public.example.test"}).ready,false);
 assert.equal(stripeTestReadiness({...fixture,STRIPE_TEST_APP_URL:"https://user:pass@public.example.test"}).ready,false);
 assert.equal(stripeTestReadiness({...fixture,STRIPE_TEST_APP_URL:"https://public.example.test"}).ready,true);
});
test("sandbox Stripe price contract requires two active MXN monthly prices with IVA exclusive",async()=>{
 const {stripeTestCatalogReadiness}=await import("../lib/stripe-test-readiness.ts");
 const prices=[
  {id:fixture.STRIPE_TEST_STARTER_PRICE_ID,livemode:false,active:true,currency:'mxn',type:'recurring',tax_behavior:'exclusive',unit_amount:24900,recurring:{interval:'month'}},
  {id:fixture.STRIPE_TEST_PRO_PRICE_ID,livemode:false,active:true,currency:'mxn',type:'recurring',tax_behavior:'exclusive',unit_amount:69900,recurring:{interval:'month'}}
 ];
 assert.equal(stripeTestCatalogReadiness(fixture,prices).ready,true);
 for(const patch of [{livemode:true},{tax_behavior:'inclusive'},{currency:'usd'},{active:false},{recurring:{interval:'year'}}]){
  assert.equal(stripeTestCatalogReadiness(fixture,[{...prices[0],...patch},prices[1]]).ready,false);
 }
 assert.equal(stripeTestCatalogReadiness(fixture,[prices[0]]).ready,false);
});
