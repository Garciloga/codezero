import test from 'node:test';import assert from 'node:assert/strict';import {loadTs} from './helpers/load-typescript.mjs';
const checkoutFile='app/api/stripe/checkout/route.ts';
function checkout({price={},support=false,profile={},authError=false}={}){
 let created=0;class Stripe{prices={retrieve:async()=>({active:true,currency:'mxn',unit_amount:24900,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},...price})};checkout={sessions:{create:async()=>{created++;return {url:'https://checkout.stripe.com/test'}}}};billingPortal={sessions:{create:async()=>({url:'https://billing.stripe.com/test'})}};}
 const {POST}=loadTs(checkoutFile,{'stripe':Stripe,'next/server':{NextResponse:{json:Response.json}},'../../../../lib/support-session':{supportSession:async()=>support?{}:null},'../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:{id:'user',email:'qa@example.invalid'}},error:authError?{}:null})},from:()=>({select:()=>({eq:()=>({single:async()=>({data:{status:'active',plan_name:'free',...profile},error:null})})})})})},'../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})}});
 return {POST,created:()=>created};
}
const request=(data)=>new Request('https://garciloga.example/api/stripe/checkout',{method:'POST',headers:{origin:'https://garciloga.example','content-type':'application/json'},body:JSON.stringify({termsAccepted:true,...data})});
// The route now requires explicit terms acceptance; fixtures send it unless a test overrides it.
test('checkout without terms acceptance is rejected before Stripe is called',async()=>{const c=checkout();const r=await c.POST(request({plan:'starter',paymentAuthorization:true,termsAccepted:false}));assert.equal(r.status,400);assert.equal((await r.json()).error,'TERMS_ACCEPTANCE_REQUIRED');assert.equal(c.created(),0);});
const saved={...process.env};process.env.STRIPE_SECRET_KEY='sk_test_local_fixture';process.env.NEXT_PUBLIC_APP_URL='https://garciloga.example';process.env.STRIPE_STARTER_PRICE_ID='price_starter';
test.after(()=>{for(const k of ['STRIPE_SECRET_KEY','NEXT_PUBLIC_APP_URL','STRIPE_STARTER_PRICE_ID'])if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];});
test('checkout checks server price before creating session',async()=>{const c=checkout();assert.equal((await c.POST(request({plan:'starter',paymentAuthorization:true}))).status,200);assert.equal(c.created(),1);});
test('USD checkout requires activation and validates its fixed server price',async()=>{
 const keys=['GARCILOGA_USD_BILLING_ENABLED','STRIPE_STARTER_USD_PRICE_ID','STRIPE_PRO_USD_PRICE_ID'];
 const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.STRIPE_STARTER_USD_PRICE_ID='price_usd_starter';process.env.STRIPE_PRO_USD_PRICE_ID='price_usd_pro';delete process.env.GARCILOGA_USD_BILLING_ENABLED;
  const payload={plan:'starter',currency:'usd',paymentAuthorization:true};
  let c=checkout({price:{currency:'usd',unit_amount:1270}});assert.equal((await c.POST(request(payload))).status,409);assert.equal(c.created(),0);
  process.env.GARCILOGA_USD_BILLING_ENABLED='1';
  c=checkout({price:{currency:'usd',unit_amount:1270}});assert.equal((await c.POST(request(payload))).status,200);assert.equal(c.created(),1);
  c=checkout({price:{currency:'usd',unit_amount:24900}});assert.equal((await c.POST(request(payload))).status,409);assert.equal(c.created(),0);
  c=checkout();assert.equal((await c.POST(request({...payload,interval:'year'}))).status,409);assert.equal(c.created(),0);
  c=checkout();assert.equal((await c.POST(request({...payload,currency:'eur'}))).status,400);assert.equal(c.created(),0);
 }finally{for(const k of keys)if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}
});
for(const [name,price] of [['currency',{currency:'usd'}],['amount',{unit_amount:1}],['inactive',{active:false}],['interval',{recurring:{interval:'year',interval_count:1}}]])test('checkout rejects price '+name,async()=>{const c=checkout({price});assert.equal((await c.POST(request({plan:'starter',paymentAuthorization:true}))).status,409);assert.equal(c.created(),0);});
test('support context cannot create checkout',async()=>{const c=checkout({support:true});assert.equal((await c.POST(request({plan:'starter',paymentAuthorization:true}))).status,403);assert.equal(c.created(),0);});
test('deleted account cannot create checkout',async()=>{const c=checkout({profile:{deleted_at:'2026-10-20'}});assert.equal((await c.POST(request({plan:'starter',paymentAuthorization:true}))).status,403);});
test('auth error cannot use partial user data',async()=>{const c=checkout({authError:true});assert.equal((await c.POST(request({plan:'starter',paymentAuthorization:true}))).status,401);assert.equal(c.created(),0);});
test('oversized body cannot reach Stripe creation',async()=>{const c=checkout();assert.equal((await c.POST(request({plan:'starter',padding:'x'.repeat(9000),paymentAuthorization:true}))).status,400);assert.equal(c.created(),0);});
function webhook(state='claimed',signature='valid',failedFinish=false){let reads=0,rpcs=[];class Stripe{webhooks={constructEvent:()=>({id:'evt_test1234',type:'unhandled.event',data:{object:{}}})};}
 const admin={rpc:async(name,args)=>{rpcs.push({name,args});return {data:name==='stripe_claim_webhook_event'?state:!failedFinish,error:null};}};
 const {POST}=loadTs('app/api/stripe/webhook/route.ts',{'stripe':Stripe,'next/headers':{headers:async()=>new Headers(signature?{'stripe-signature':signature}:{})},'../../../../lib/admin':{createAdminSupabase:()=>admin},'../../../../lib/operation-observability':{observeOperation:(_n,fn)=>fn},'../../../../lib/seat-billing':{syncSeatSubscription:async()=>{}},'../../../../lib/business-intelligence/finance-ledger.mjs':{recordSeatInvoicePayment:async()=>false}});
 return {call:()=>{process.env.STRIPE_WEBHOOK_SECRET='whsec_local_fixture';return POST({text:async()=>{reads++;return '{}'}})},reads:()=>reads,rpcs};
}
test('webhook has atomic claim and finishes with exact token',async()=>{const w=webhook();assert.equal((await w.call()).status,200);assert.equal(w.rpcs[0].args.p_claim,w.rpcs[1].args.p_claim);});
test('busy webhook returns retryable response',async()=>{const w=webhook('busy');assert.equal((await w.call()).status,503);assert.equal(w.rpcs.length,1);});
test('processed webhook is a no-op',async()=>{const w=webhook('processed');assert.equal((await w.call()).status,200);assert.equal(w.rpcs.length,1);});
test('unsigned webhook does not consume the body',async()=>{const w=webhook('claimed','');assert.equal((await w.call()).status,400);assert.equal(w.reads(),0);assert.equal(w.rpcs.length,0);});
test('lost finishing lease cannot acknowledge success',async()=>{const w=webhook('claimed','valid',true);assert.equal((await w.call()).status,500);});
