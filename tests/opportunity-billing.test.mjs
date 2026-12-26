import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {opportunityPrice,opportunitiesIncluded}=loadTs('lib/opportunity-pricing.ts');
const {opportunitySubscription,syncOpportunitySubscription}=loadTs('lib/opportunity-billing.ts');
const uid='00000000-0000-4000-8000-000000000001';
const sub=()=>({id:'sub_opportunity',created:100,metadata:{user_id:uid,addon_key:'opportunities',billing_version:'opportunities-v1'},customer:'cus_a',status:'active',cancel_at_period_end:false,latest_invoice:'in_paid',items:{data:[{id:'si_a',quantity:1,current_period_end:2000000000,price:{id:'price_a',currency:'mxn',unit_amount:4800,recurring:{interval:'month',interval_count:1}}}]}});
function adapter({status='paid',paid=4800,customer='cus_a',old=null,currentStatus='active',currentCreated=300}={}){
 const writes=[];
 const admin={from:table=>({select:()=>({eq(){return this;},maybeSingle:async()=>({data:table==='profiles'?{id:uid,status:'active',stripe_customer_id:customer}:old?{stripe_subscription_id:old}:null,error:null})}),upsert:async data=>{writes.push({table,data});return {error:null};}})};
 const stripe={invoices:{retrieve:async()=>({id:'in_paid',status,amount_paid:paid})},subscriptions:{retrieve:async()=>({status:currentStatus,created:currentCreated})}};
 return {admin,stripe,writes};
}
test('normal price is 60 MXN, Pro discount is exactly 20%, Pro does not grant free access',()=>{
 assert.equal(opportunityPrice('free'),6000);assert.equal(opportunityPrice('starter'),6000);assert.equal(opportunityPrice('pro'),6000*.8);
 assert.equal(opportunitiesIncluded({status:'active',plan_name:'pro'}),false);
 assert.equal(opportunitiesIncluded({status:'active',plan_name:'enterprise'}),true);
 assert.equal(opportunitiesIncluded({status:'inactive',role:'owner'}),false);
});
test('fulfillment rejects forged amount, currency, interval, quantity and subscription identity',()=>{
 for(const change of [s=>s.items.data[0].price.unit_amount=1,s=>s.items.data[0].price.currency='usd',s=>s.items.data[0].price.recurring.interval='year',s=>s.items.data[0].quantity=2,s=>s.metadata.billing_version='forged']){const s=sub();change(s);assert.equal(opportunitySubscription(s),false);}
});
test('only a paid invoice grants dated access and never updates the base plan',async()=>{
 const a=adapter();assert.equal(await syncOpportunitySubscription(a.stripe,a.admin,sub()),true);
 assert.equal(a.writes[0].table,'account_addons');assert.equal(a.writes[0].data.status,'active');assert.equal(a.writes[0].data.paid_until,new Date(2000000000000).toISOString());
 for(const o of [{status:'open'},{paid:0}]){const a=adapter(o);await syncOpportunitySubscription(a.stripe,a.admin,sub());assert.equal(a.writes[0].data.status,'incomplete');assert.equal(a.writes[0].data.paid_until,null);}
});
test('customer mismatch fails closed, deletion revokes, stale replacement event cannot overwrite',async()=>{
 const bad=adapter({customer:'cus_other'});await assert.rejects(syncOpportunitySubscription(bad.stripe,bad.admin,sub()));assert.equal(bad.writes.length,0);
 const gone=adapter();await syncOpportunitySubscription(gone.stripe,gone.admin,sub(),true);assert.equal(gone.writes[0].data.status,'canceled');
 const old=adapter({old:'sub_replacement'});await syncOpportunitySubscription(old.stripe,old.admin,sub());assert.equal(old.writes.length,0);
});

test('old subscription events cannot resurrect an expired or canceled newer opportunities subscription',async()=>{
 const stale=adapter({old:'sub_newer',currentStatus:'canceled',currentCreated:200});
 assert.equal(await syncOpportunitySubscription(stale.stripe,stale.admin,sub()),true);
 assert.equal(stale.writes.length,0,'older webhook must not change newer canceled subscription');
 const expired=adapter({old:'sub_newer',currentStatus:'incomplete_expired',currentCreated:200});
 await syncOpportunitySubscription(expired.stripe,expired.admin,sub());
 assert.equal(expired.writes.length,0);
 const missingTimestamp=adapter({old:'sub_newer',currentStatus:'canceled',currentCreated:null});
 await syncOpportunitySubscription(missingTimestamp.stripe,missingTimestamp.admin,sub());
 assert.equal(missingTimestamp.writes.length,0,'missing timestamp must fail closed');
 const sameCreated=adapter({old:'sub_newer',currentStatus:'canceled',currentCreated:100});
 await syncOpportunitySubscription(sameCreated.stripe,sameCreated.admin,sub());
 assert.equal(sameCreated.writes.length,0,'equal creation time cannot prove a replacement is newer');
 const genuineReplacement=adapter({old:'sub_older',currentStatus:'canceled',currentCreated:50});
 await syncOpportunitySubscription(genuineReplacement.stripe,genuineReplacement.admin,sub());
 assert.equal(genuineReplacement.writes.length,1,'newly created subscription may replace canceled older subscription');
 assert.equal(genuineReplacement.writes[0].data.stripe_subscription_id,'sub_opportunity');
 const currentActive=adapter({old:'sub_older',currentStatus:'active',currentCreated:50});
 await syncOpportunitySubscription(currentActive.stripe,currentActive.admin,sub());
 assert.equal(currentActive.writes.length,0,'active subscription is not replaceable');
});

function checkoutRoute({plan='pro',trusted=true,session=true,existing=false}={}){
 const calls=[];
 const admin={from:()=>({select:()=>({eq(){return this;},single:async()=>({data:{stripe_customer_id:'cus_a',status:'active'},error:null})})}),rpc:async(_name,args)=>{calls.push({reserve:args});return {data:{operation_id:'abcdefab-0000-4000-8000-000000000001',amount_cents:args.p_amount,expires_at:new Date(Date.now()+2100000).toISOString()},error:null};}};
 class StripeMock{constructor(){this.subscriptions={list:async()=>({has_more:false,data:existing?[{metadata:{addon_key:'opportunities'},status:'active'}]:[]})};this.checkout={sessions:{create:async(payload,options)=>{calls.push({payload,options});return {url:'https://checkout.stripe.com/c/pay/test'};}}};}}
 process.env.STRIPE_SECRET_KEY='sk_test_placeholder';process.env.NEXT_PUBLIC_APP_URL='https://garciloga.test';
 const {POST}=loadTs('app/api/opportunities/checkout/route.ts',{
  stripe:StripeMock,
  '../../../../lib/workspace-server':{workspaceUser:async()=>session?{user:{id:uid},profile:{status:'active',plan_name:plan}}:null},
  '../../../../lib/workspace-sandbox':{trustedWorkspaceMutation:()=>trusted},
  '../../../../lib/admin':{createAdminSupabase:()=>admin},
  '../../../../lib/bounded-json':{boundedJson:req=>req.json()},
  '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  '../../../../lib/support-session':{supportSession:async()=>null},
  '../../../../lib/opportunities-server':{opportunitiesEnabled:()=>true},
 });return {POST,calls};
}
const request=(consent=true,termsAccepted=true)=>new Request('https://garciloga.test/api/opportunities/checkout',{method:'POST',body:JSON.stringify({paymentAuthorization:consent,termsAccepted,amount:1,plan:'pro',user_id:'forged'})});
test('checkout prices come from the verified plan, never submitted amounts or identities',async()=>{
 for(const [plan,amount] of [['pro',4800],['free',6000],['starter',6000]]){
  const r=checkoutRoute({plan});assert.equal((await r.POST(request())).status,200);
  const {payload,options}=r.calls[1];assert.equal(payload.line_items[0].price_data.unit_amount,amount);assert.equal(payload.line_items[0].price_data.recurring.interval,'month');assert.equal(payload.metadata.user_id,uid);assert.equal(payload.customer,'cus_a');assert.match(options.idempotencyKey,/^opportunity-checkout-/);
 }
});
test('checkout requires trusted origin, authenticated account, consent and no existing subscription',async()=>{
 for(const [options,status] of [[{trusted:false},403],[{session:false},401],[{existing:true},409]]){const r=checkoutRoute(options);assert.equal((await r.POST(request())).status,status);assert.equal(r.calls.length,0);}
 const r=checkoutRoute();assert.equal((await r.POST(request(false))).status,400);assert.equal(r.calls.length,0);
 const noTerms=checkoutRoute();assert.equal((await noTerms.POST(request(true,false))).status,400);assert.equal(noTerms.calls.length,0);
 const included=checkoutRoute({plan:'enterprise'});assert.equal((await (await included.POST(request())).json()).included,true);assert.equal(included.calls.length,0);
});
