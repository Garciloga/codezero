import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const variables={STRIPE_SECRET_KEY:'sk_test_local_fixture',STRIPE_STARTER_PRICE_ID:'price_mxn_starter',STRIPE_PRO_PRICE_ID:'price_mxn_pro',STRIPE_STARTER_USD_PRICE_ID:'price_usd_starter',STRIPE_PRO_USD_PRICE_ID:'price_usd_pro',GARCILOGA_USD_BILLING_ENABLED:'1',NEXT_PUBLIC_APP_URL:'https://garciloga.example'};
const saved=Object.fromEntries(Object.keys(variables).map(key=>[key,process.env[key]]));
Object.assign(process.env,variables);
test.after(()=>{for(const key of Object.keys(variables))if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];});
function fixture({existing=false,subscriptionCurrency='usd',priceCurrency='usd',amount=1270}={}){
 const sessions=[];
 const profile={role:'student',status:'active',stripe_customer_id:existing?'cus_fixture':null,stripe_subscription_id:existing?'sub_fixture':null};
 const item={id:'si_fixture',quantity:5,price:{id:subscriptionCurrency==='usd'?'price_usd_starter':'price_mxn_starter',currency:subscriptionCurrency}};
 class Stripe{
  prices={retrieve:async id=>({id,active:true,currency:priceCurrency,unit_amount:amount,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}})};
  subscriptions={retrieve:async()=>({id:'sub_fixture',customer:'cus_fixture',status:'active',items:{data:[item]}})};
  checkout={sessions:{create:async(body,options)=>{sessions.push({body,options});return{url:'https://checkout.stripe.com/test'};}}};
 }
 const admin={from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:null,error:null}),insert:async()=>({error:null})})};
 const {POST}=loadTs('app/api/stripe/seats/route.ts',{
  stripe:Stripe,'next/server':{NextResponse:{json:Response.json}},
  '../../../../lib/admin':{createAdminSupabase:()=>admin},
  '../../../../lib/supabase-server':{getServerUser:async()=>({data:{user:{id:'user',email:'qa@example.invalid',email_confirmed_at:new Date().toISOString()}}}),createServerSupabase:async()=>({from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:profile})})})},
  '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  '../../../../lib/seat-billing':{syncSeatSubscription:async()=>{throw Error('Unexpected mutation');}},
 });
 return {POST,sessions};
}
function request(currency='usd'){
 const form=new FormData();
 for(const [key,value]of Object.entries({request_id:'00000000-0000-4000-8000-000000000001',seats:'5',plan:'starter',company_name:'Synthetic Company',payment_authorization:'1',permissions_acknowledged:'1',terms_accepted:'1',currency}))form.set(key,value);
 return new Request('https://garciloga.example/api/stripe/seats',{method:'POST',headers:{Origin:'https://garciloga.example'},body:form});
}
test('USD seats send a fixed approved price and rounded unit quantity to Checkout',async()=>{
 const f=fixture();assert.equal((await f.POST(request())).status,200);
 assert.equal(f.sessions.length,1);assert.equal(f.sessions[0].body.currency,'usd');
 assert.deepEqual(f.sessions[0].body.line_items,[{price:'price_usd_starter',quantity:5}]);
 assert.equal(f.sessions[0].body.metadata.billing_currency,'usd');
 assert.equal(f.sessions[0].options.idempotencyKey,'garciloga-seat-checkout-00000000-0000-4000-8000-000000000001');
});
test('seat checkout cannot use an MXN price or incorrect USD amount',async()=>{
 for(const options of [{priceCurrency:'mxn'},{amount:24900}]){const f=fixture(options);assert.equal((await f.POST(request())).status,503);assert.equal(f.sessions.length,0);}
});
test('changing existing subscription currency is rejected before any mutation',async()=>{
 const f=fixture({existing:true,subscriptionCurrency:'mxn'}),response=await f.POST(request());
 assert.equal(response.status,409);assert.equal((await response.json()).error,'CURRENCY_CHANGE_REQUIRES_NEW_SUBSCRIPTION');assert.equal(f.sessions.length,0);
});

test('seat checkout rejects requests missing the separate legal confirmation',async()=>{
 const f=fixture();
 const req=request();const data=await req.formData();data.delete('terms_accepted');
 const incomplete=new Request('https://garciloga.example/api/stripe/seats',{method:'POST',headers:{Origin:'https://garciloga.example'},body:data});
 const response=await f.POST(incomplete);
 assert.equal(response.status,400);
 assert.equal((await response.json()).error,'TERMS_ACCEPTANCE_REQUIRED');
 assert.equal(f.sessions.length,0);
});
