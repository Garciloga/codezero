import test from 'node:test';import assert from 'node:assert/strict';import RealStripe from 'stripe';import {loadTs} from './helpers/load-typescript.mjs';
// Offline acceptance scenarios from docs/stripe-test-checkout-validation.md: real Stripe signatures, fake Stripe API and database.
// This is not evidence of a Stripe Test payment; it proves webhook handling before that E2E run.
const secret=['whsec','scenario','fixture'].join('_');
const env={STRIPE_SECRET_KEY:['sk','test','scenario'].join('_'),STRIPE_WEBHOOK_SECRET:secret,STRIPE_STARTER_PRICE_ID:'price_starter',STRIPE_PRO_PRICE_ID:'price_pro'};
const saved={};for(const k of Object.keys(env)){saved[k]=process.env[k];process.env[k]=env[k];}
test.after(()=>{for(const k of Object.keys(env))if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];});

// Minimal Supabase stand-in: records every write and answers reads from table rows.
function database(rows={}){
 const writes=[],rpcs=[],leases=new Map();let failUpdates=false;
 const from=table=>{const q={table,filters:[],op:'select'};const b={
  select(){if(q.op!=='select')q.returning=true;return b;},update(v){q.op='update';q.values=v;return b;},upsert(v,o){q.op='upsert';q.values=v;q.options=o;return b;},
  eq(c,v){q.filters.push([c,v]);return b;},is(c,v){q.filters.push([c,v]);return b;},
  maybeSingle(){return run(true);},single(){return run(true);},then(ok,ko){return run(false).then(ok,ko);}};
  const run=async one=>{
   if(q.op!=='select'){if(failUpdates)return {data:null,error:new Error('db down')};writes.push(q);
    // Like PostgREST: an update changes only matching rows and, with .select(), returns them (zero rows -> null).
    if(q.op!=='update')return {data:null,error:null};
    const hit=(rows[table]??[]).filter(r=>q.filters.every(([c,v])=>r[c]===v));for(const r of hit)Object.assign(r,q.values);
    return {data:q.returning?(one?hit[0]??null:hit):null,error:null};}
   const match=(rows[table]??[]).filter(r=>q.filters.every(([c,v])=>r[c]===v));return {data:one?match[0]??null:match,error:null};};
  return b;};
 const rpc=async(name,args)=>{rpcs.push({name,args});
  if(name==='stripe_claim_webhook_event'){const l=leases.get(args.p_event_id);if(l?.done)return {data:'processed',error:null};if(l?.claim)return {data:'busy',error:null};leases.set(args.p_event_id,{claim:args.p_claim});return {data:'claimed',error:null};}
  if(name==='stripe_finish_webhook_event'){const l=leases.get(args.p_event_id);if(l?.claim!==args.p_claim)return {data:false,error:null};leases.set(args.p_event_id,args.p_success?{done:true}:{});return {data:true,error:null};}
  if(name==='sync_company_seat_renewal')return {data:null,error:null};
  return {data:null,error:new Error('unexpected rpc '+name)};};
 return {from,rpc,writes,rpcs,leases,fail(v){failUpdates=v;},written:(table,op)=>writes.filter(w=>w.table===table&&(!op||w.op===op))};
}
const seatPrice={id:'price_pro',currency:'mxn',unit_amount:69900,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
function subscription(over={}){return {id:'sub_1',object:'subscription',status:'active',customer:'cus_1',livemode:false,cancel_at_period_end:false,metadata:{user_id:'user_1'},latest_invoice:'in_latest',pending_update:null,items:{data:[{id:'si_1',quantity:1,price:{...seatPrice},current_period_start:1760000000,current_period_end:1762600000}]},...over};}
// The buyer exists as an active, not-yet-paid profile: the route must persist and read back its paid plan.
const buyer=()=>({id:'user_1',status:'active',deleted_at:null,plan_name:'free',billing_status:null,stripe_subscription_id:null});
function harness({sub=subscription(),invoices={},rows={}}={}){
 const db=database({...rows,profiles:rows.profiles??[buyer()]});let current=sub;const calls=[];
 class Stripe extends RealStripe{constructor(key){super(key);
  this.subscriptions={retrieve:async id=>{calls.push(['subscriptions.retrieve',id]);assert.equal(id,current.id);return structuredClone(current);}};
  this.invoices={listLineItems:async id=>{calls.push(['invoices.listLineItems',id]);return {object:'list',data:structuredClone(invoices[id]?.lines?.data??[]),has_more:false};},
   retrieve:async id=>{calls.push(['invoices.retrieve',id]);return structuredClone(invoices[id]??{id,status:'open',customer:'cus_1',lines:{data:[]},parent:{subscription_details:{subscription:current.id}}});}};
  this.subscriptionSchedules={create:async()=>assert.fail('no tutor schedule expected')};}}
 const {POST}=loadTs('app/api/stripe/webhook/route.ts',{stripe:Stripe,'next/headers':{headers:async()=>globalThis.__stripeScenarioHeaders},'../../../../lib/admin':{createAdminSupabase:()=>db},'./admin':{createAdminSupabase:()=>db},'../../../../lib/operation-observability':{observeOperation:(_n,fn)=>fn},'./operation-observability':{recordOperationEvent:async()=>{}},'../../../../lib/business-intelligence/finance-ledger.mjs':{recordSeatInvoicePayment:async()=>{calls.push(['ledger']);return true;}},'../../../../lib/opportunity-billing':{syncOpportunitySubscription:async()=>assert.fail('not an opportunity event')}});
 const deliver=async(event,{sign=secret}={})=>{const payload=JSON.stringify({object:'event',created:1760000000,livemode:false,...event});
  globalThis.__stripeScenarioHeaders=new Headers({'stripe-signature':RealStripe.webhooks.generateTestHeaderString({payload,secret:sign})});
  return POST(new Request('https://garciloga.example/api/stripe/webhook',{method:'POST',body:payload}));};
 return {db,deliver,calls,setSubscription(s){current=s;}};
}
const checkout=(over={})=>({id:'evt_checkout',type:'checkout.session.completed',data:{object:{id:'cs_1',object:'checkout.session',mode:'subscription',payment_status:'paid',client_reference_id:'user_1',customer:'cus_1',subscription:'sub_1',livemode:false,metadata:{user_id:'user_1',plan_name:'pro'},...over}}});
const profileUpdates=db=>db.written('profiles','update');

test('signed checkout activates the verified plan exactly once',async()=>{
 const h=harness();assert.equal((await h.deliver(checkout())).status,200);
 const [u]=profileUpdates(h.db);assert.equal(profileUpdates(h.db).length,1);
 assert.equal(u.values.plan_name,'pro');assert.equal(u.values.billing_status,'active');assert.equal(u.values.stripe_subscription_id,'sub_1');
 assert.deepEqual(u.filters,[['id','user_1'],['status','active'],['deleted_at',null]]);
});

test('replayed webhook is idempotent and never writes twice',async()=>{
 const h=harness();await h.deliver(checkout());const r=await h.deliver(checkout());
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{received:true,duplicate:true});
 assert.equal(profileUpdates(h.db).length,1);assert.equal(h.calls.filter(c=>c[0]==='subscriptions.retrieve').length,1);
});

test('forged signature or tampered body never reaches the database',async()=>{
 const h=harness();assert.equal((await h.deliver(checkout(),{sign:['whsec','attacker'].join('_')})).status,400);
 assert.equal(h.db.rpcs.length,0);assert.equal(h.db.writes.length,0);
});

test('unpaid checkout does not activate a plan',async()=>{
 const h=harness();assert.equal((await h.deliver(checkout({payment_status:'unpaid'}))).status,200);assert.equal(profileUpdates(h.db).length,0);
});

test('checkout metadata cannot upgrade beyond the price actually charged',async()=>{
 const h=harness({sub:subscription({items:{data:[{id:'si_1',quantity:1,price:{...seatPrice,id:'price_starter',unit_amount:24900}}]}})});
 assert.equal((await h.deliver(checkout())).status,500);assert.equal(profileUpdates(h.db).length,0);
 assert.equal(h.db.rpcs.at(-1).args.p_success,false);
});

test('failed processing stays retryable and a later delivery recovers',async()=>{
 const h=harness();h.db.fail(true);assert.equal((await h.deliver(checkout())).status,500);
 assert.equal(h.db.leases.get('evt_checkout').done,undefined);assert.equal(h.db.rpcs.at(-1).args.p_error,'WEBHOOK_PROCESSING_FAILED');
 h.db.fail(false);assert.equal((await h.deliver(checkout())).status,200);
 assert.equal(h.db.leases.get('evt_checkout').done,true);assert.equal(profileUpdates(h.db).length,1);
});

test('concurrent delivery of a claimed event is deferred, not processed twice',async()=>{
 const h=harness();h.db.leases.set('evt_checkout',{claim:'other-worker'});const r=await h.deliver(checkout());
 assert.equal(r.status,503);assert.equal(r.headers.get('Retry-After'),'30');assert.equal(h.db.writes.length,0);
});

const invoiceEvent=(type,id='in_latest')=>({id:'evt_'+type+id,type,data:{object:{id,object:'invoice'}}});
test('payment failure on the latest invoice marks the account past due',async()=>{
 const h=harness();assert.equal((await h.deliver(invoiceEvent('invoice.payment_failed'))).status,200);
 const [u]=profileUpdates(h.db);assert.equal(u.values.billing_status,'past_due');assert.deepEqual(u.filters,[['stripe_subscription_id','sub_1'],['stripe_customer_id','cus_1']]);
});

test('out-of-order invoice events cannot overwrite the latest billing state',async()=>{
 const h=harness({invoices:{in_old:{id:'in_old',status:'paid',customer:'cus_1',lines:{data:[]},parent:{subscription_details:{subscription:'sub_1'}}}}});
 assert.equal((await h.deliver(invoiceEvent('invoice.paid','in_old'))).status,200);assert.equal(profileUpdates(h.db).length,0);
 assert.ok(h.calls.some(c=>c[0]==='ledger'),'paid invoices are still recorded in the ledger');
});

test('invoice.paid only reactivates when the invoice is actually paid',async()=>{
 const open=harness();await open.deliver(invoiceEvent('invoice.paid'));assert.equal(profileUpdates(open.db).length,0);
 const paid=harness({invoices:{in_latest:{id:'in_latest',status:'paid',customer:'cus_1',lines:{data:[]},parent:{subscription_details:{subscription:'sub_1'}}}}});
 await paid.deliver(invoiceEvent('invoice.paid'));assert.equal(profileUpdates(paid.db)[0].values.billing_status,'active');
});

const subEvent=(type,over={},previous)=>({id:'evt_'+type,type,data:{object:subscription(over),...(previous?{previous_attributes:previous}:{})}});
test('subscription states map to access: past_due keeps plan, unpaid and incomplete drop it',async()=>{
 for(const [status,plan,subId] of [['past_due','pro','sub_1'],['unpaid','free',null],['incomplete','free',null],['canceled','free',null]]){
  const h=harness({sub:subscription({status})});assert.equal((await h.deliver(subEvent('customer.subscription.updated',{status}))).status,200);
  const [u]=profileUpdates(h.db);assert.equal(u.values.plan_name,plan,status);assert.equal(u.values.billing_status,status);assert.equal(u.values.stripe_subscription_id,subId,status);
 }
});

test('updated events trust the freshly retrieved subscription over the stale payload',async()=>{
 const h=harness({sub:subscription({status:'unpaid'})});await h.deliver(subEvent('customer.subscription.updated',{status:'active'}));
 assert.equal(profileUpdates(h.db)[0].values.plan_name,'free');
});

test('cancellation is scheduled, then ends access while keeping history',async()=>{
 const rows={profiles:[{id:'user_1',stripe_subscription_id:'sub_1'}]};
 const scheduled=harness({sub:subscription({cancel_at_period_end:true}),rows});
 await scheduled.deliver(subEvent('customer.subscription.updated',{cancel_at_period_end:true},{cancel_at_period_end:false}));
 assert.equal(scheduled.db.written('account_cancellation_history')[0].values.action,'scheduled');
 assert.equal(profileUpdates(scheduled.db)[0].values.plan_name,'pro');assert.equal(profileUpdates(scheduled.db)[0].values.stripe_cancel_at_period_end,true);
 const ended=harness({rows});assert.equal((await ended.deliver(subEvent('customer.subscription.deleted',{status:'canceled'}))).status,200);
 const [h]=ended.db.written('account_cancellation_history');assert.equal(h.values.action,'ended');assert.equal(h.values.event_id,'evt_customer.subscription.deleted');assert.equal(h.options.ignoreDuplicates,true);
 const [u]=profileUpdates(ended.db);assert.equal(u.values.plan_name,'free');assert.equal(u.values.billing_status,'canceled');
 assert.ok(!ended.calls.some(c=>c[0]==='subscriptions.retrieve'),'deleted subscriptions are not re-fetched');
});

const seatRows={company_seat_orders:[{id:'order_1',organization_id:'org_1',stripe_subscription_id:'sub_1',stripe_customer_id:'cus_1'}]};
const seats=(quantity,over={})=>subscription({metadata:{},items:{data:[{id:'si_1',quantity,price:{...seatPrice},current_period_start:1760000000,current_period_end:1762600000}]},...over});
const seatSync=db=>db.rpcs.filter(r=>r.name==='sync_company_seat_renewal');
test('seat order syncs the contracted quantity only with a paid latest invoice',async()=>{
 const h=harness({sub:seats(7),rows:seatRows,invoices:{in_latest:{id:'in_latest',status:'paid'}}});
 assert.equal((await h.deliver(subEvent('customer.subscription.updated',{metadata:{}}))).status,200);
 const [s]=seatSync(h.db);assert.equal(s.args.p_seats,7);assert.equal(s.args.p_paid,true);assert.equal(s.args.p_active,true);assert.equal(s.args.p_plan,'pro');
});

test('seat increase awaiting payment keeps the previously paid capacity',async()=>{
 const h=harness({sub:seats(9,{pending_update:{subscription_items:[{id:'si_1',quantity:9}]}}),rows:seatRows});
 assert.equal((await h.deliver(subEvent('customer.subscription.updated',{metadata:{}}))).status,200);
 assert.equal(seatSync(h.db).length,0);assert.equal(h.db.written('organization_contracts').length,0);
});

test('seat quantity below the minimum revokes the company contract',async()=>{
 const h=harness({sub:seats(4),rows:seatRows});await h.deliver(subEvent('customer.subscription.updated',{metadata:{}}));
 assert.equal(seatSync(h.db).length,0);const [r]=h.db.written('organization_contracts');assert.equal(r.values.active,false);assert.deepEqual(r.filters,[['organization_id','org_1']]);
});

test('seat subscription for another customer is rejected',async()=>{
 const h=harness({sub:seats(7,{customer:'cus_other'}),rows:seatRows});
 assert.equal((await h.deliver(subEvent('customer.subscription.updated',{metadata:{},customer:'cus_other'}))).status,500);
 assert.equal(seatSync(h.db).length,0);assert.equal(h.db.leases.get('evt_customer.subscription.updated').done,undefined);
});

test('deleted seat subscription is synced as inactive',async()=>{
 const h=harness({sub:seats(7),rows:seatRows,invoices:{in_latest:{id:'in_latest',status:'paid'}}});
 await h.deliver(subEvent('customer.subscription.deleted',{metadata:{},status:'canceled',items:seats(7).items}));
 assert.equal(seatSync(h.db)[0].args.p_active,false);
});

test('paid checkout is not acknowledged when no active profile was actually updated',async()=>{
 for(const profiles of [[],[{id:'user_1',status:'active',deleted_at:'2026-10-01T00:00:00Z',plan_name:'free',billing_status:null,stripe_subscription_id:null}]]){
  const h=harness({rows:{profiles}});
  assert.equal((await h.deliver(checkout())).status,500);
  assert.notEqual(h.db.leases.get('evt_checkout')?.done,true,'event stays retryable');
  assert.equal(h.db.rpcs.at(-1).args.p_success,false);
 }
});
