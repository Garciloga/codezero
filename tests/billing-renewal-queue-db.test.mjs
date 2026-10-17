import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';

// Real disposable PostgreSQL-engine coverage WHEN dependencies are installed.
// Minimal synthetic fixtures, not the full Garciloga DB, Stripe or Supabase QA.
const setup=[
"create role anon; create role authenticated; create role service_role bypassrls;",
"grant usage on schema public to anon,authenticated,service_role;",
"create table public.organizations(id uuid primary key,active boolean not null default true);",
"create table public.profiles(id uuid primary key,status text not null);",
"create table public.organization_memberships(organization_id uuid not null references public.organizations(id),user_id uuid not null references public.profiles(id),role text not null,active boolean not null);",
"create table public.company_seat_orders(id uuid primary key,requester_id uuid not null references public.profiles(id),organization_id uuid not null references public.organizations(id),stripe_subscription_id text not null,stripe_customer_id text,plan_name text not null,requested_seats integer not null,status text not null,updated_at timestamptz not null default now());",
"create table public.organization_contracts(organization_id uuid primary key references public.organizations(id),reference text not null,plan_name text not null,seat_limit integer not null,valid_until timestamptz not null,active boolean not null);",
"create table public.billing_test_reservations(organization_id uuid not null,seat_reservations integer not null);",
"create function public.company_seat_usage(p_org uuid) returns integer language sql stable security invoker set search_path='' as $$select (select count(*)::integer from public.organization_memberships where organization_id=p_org and active)+coalesce((select sum(seat_reservations)::integer from public.billing_test_reservations where organization_id=p_org),0)$$;",
"grant select,update on all tables in schema public to service_role;",
"grant execute on function public.company_seat_usage(uuid) to service_role;"
].join('\n');

const x={
 org1:'a210ea11-1111-4111-8111-111111111111',org2:'b210ea22-2222-4222-8222-222222222222',
 actor1:'a220ea11-1111-4111-8111-111111111111',actor2:'b220ea22-2222-4222-8222-222222222222',
 order1:'a230ea11-1111-4111-8111-111111111111',order2:'b230ea22-2222-4222-8222-222222222222',
 request1:'a240ea11-1111-4111-8111-111111111111',request2:'b240ea22-2222-4222-8222-222222222222',
 request3:'a240ea11-1111-4111-8111-111111111113',
 claim1:'a250ea11-1111-4111-8111-111111111111',claim2:'b250ea22-2222-4222-8222-222222222222'
};
const draft=readFileSync(fileURLToPath(new URL('../docs/billing/sql/renewal-seats-queue.draft.sql',import.meta.url)),'utf8');
const future=new Date(Date.now()+35*86400000).toISOString();
const year=new Date(Date.now()+365*86400000).toISOString();
const enqueue="select public.billing_enqueue_seat_reduction($1,$2,$3,$4,$5,$6,$7) result";
function args(req,org,actor,sub,target){return [req,org,actor,sub,7,target,future];}
async function mustReject(fn,code){await assert.rejects(fn,e=>String(e).includes(code));}

test('Billing renewal queue: isolated PostgreSQL roles, claims, seat reservations, receipts',async t=>{
 const db=new PGlite();
 async function rpc(sql,params=[]){
  await db.exec('begin; set local role service_role;');
  try{
   const res=await db.query(sql,params);
   await db.exec('commit;');
   return res.rows[0]?.result;
  }catch(error){await db.exec('rollback;');throw error;}
 }
 try{
  await db.exec(setup);
  await db.query('insert into public.organizations(id) values ($1),($2)',[x.org1,x.org2]);
  await db.query("insert into public.profiles(id,status) values ($1,'active'),($2,'active')",[x.actor1,x.actor2]);
  await db.query("insert into public.organization_memberships values ($1,$3,'owner',true),($2,$4,'owner',true)",[x.org1,x.org2,x.actor1,x.actor2]);
  await db.query("insert into public.company_seat_orders(id,requester_id,organization_id,stripe_subscription_id,stripe_customer_id,plan_name,requested_seats,status) values ($1,$3,$5,'sub_aaa111','cus_aaa111','starter',7,'active'),($2,$4,$6,'sub_bbb222','cus_bbb222','pro',7,'active')",[x.order1,x.order2,x.actor1,x.actor2,x.org1,x.org2]);
  await db.query('insert into public.organization_contracts values ($1,$3,$5,7,$7,true),($2,$4,$6,7,$7,true)',[x.org1,x.org2,'sub_aaa111','sub_bbb222','starter','pro',year]);
  for(const [org,prefix] of [[x.org1,'c'],[x.org2,'d']]){
   for(let i=0;i<4;i++){
    const person=prefix+'210ea11-1111-4111-8111-'+String(i+1).padStart(12,'0');
    await db.query("insert into public.profiles(id,status) values ($1,'active')",[person]);
    await db.query("insert into public.organization_memberships values ($1,$2,'learner',true)",[org,person]);
   }
  }
  await db.exec(draft);
  await t.test('anonymous and authenticated have no Billing privileges',async()=>{
   const res=await db.query("select has_table_privilege('authenticated','public.billing_seat_reduction_intents','select') a,has_table_privilege('anon','public.billing_seat_reduction_receipts','select') b,has_function_privilege('authenticated','public.billing_enqueue_seat_reduction(uuid,uuid,uuid,text,integer,integer,timestamptz)','execute') c");
   assert.deepEqual(res.rows[0],{a:false,b:false,c:false});
  });
  await t.test('only one unresolved request; exact replay is idempotent',async()=>{
   const p=args(x.request1,x.org1,x.actor1,'sub_aaa111',5);
   assert.equal(await rpc(enqueue,p),x.request1);
   assert.equal(await rpc(enqueue,p),x.request1);
   await mustReject(()=>rpc(enqueue,args(x.request1,x.org1,x.actor1,'sub_aaa111',6)),'REDUCTION_REQUEST_REPLAY_MISMATCH');
   await mustReject(()=>rpc(enqueue,args(x.request3,x.org1,x.actor1,'sub_aaa111',6)),'billing_one_unresolved_reduction');
  });
  await t.test('future capacity reserves reduction seats and hides inactive organizations',async()=>{
   assert.equal(await rpc('select public.billing_future_seat_capacity($1) result',[x.org1]),5);
   assert.equal(await rpc('select public.billing_future_seat_capacity($1) result',[x.org2]),7);
   await db.query('update public.organization_contracts set active=false where organization_id=$1',[x.org2]);
   assert.equal(await rpc('select public.billing_future_seat_capacity($1) result',[x.org2]),null);
   await db.query('update public.organization_contracts set active=true where organization_id=$1',[x.org2]);
   assert.equal(await rpc('select public.billing_future_seat_capacity($1) result',[x.org2]),7);
  });
  await t.test('cross tenant, pending reserved seats, contract checks',async()=>{
   await mustReject(()=>rpc(enqueue,args(x.request2,x.org2,x.actor1,'sub_bbb222',5)),'REDUCTION_NOT_AUTHORIZED');
   await db.query('insert into public.billing_test_reservations values ($1,1)',[x.org2]);
   await mustReject(()=>rpc(enqueue,args(x.request2,x.org2,x.actor2,'sub_bbb222',5)),'REDUCTION_BELOW_RESERVED_SEATS');
   await db.query('delete from public.billing_test_reservations where organization_id=$1',[x.org2]);
   assert.equal(await rpc(enqueue,args(x.request2,x.org2,x.actor2,'sub_bbb222',5)),x.request2);
  });
  await t.test('queued 7-to-5 reduction is not claimed after a new invitation reserves seat six',async()=>{
   await db.query('insert into public.billing_test_reservations values ($1,1)',[x.org1]);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[x.request1,x.claim1]),false);
   const row=(await db.query('select status,last_error_code,claim_token from public.billing_seat_reduction_intents where id=$1',[x.request1])).rows[0];
   assert.deepEqual(row,{status:'needs_reconciliation',last_error_code:'RESERVATIONS_EXCEED_TARGET',claim_token:null});
   // Simulation of an explicit human-approved reconciliation in a disposable DB only.
   await db.query('delete from public.billing_test_reservations where organization_id=$1',[x.org1]);
   await db.query("update public.billing_seat_reduction_intents set status='pending',last_error_code=null where id=$1",[x.request1]);
  });
  await t.test('claim rechecks authorization and contract after enqueue',async()=>{
   await db.query("update public.company_seat_orders set status='inactive' where id=$1",[x.order1]);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[x.request1,x.claim1]),false);
   const row=(await db.query('select status,last_error_code from public.billing_seat_reduction_intents where id=$1',[x.request1])).rows[0];
   assert.deepEqual(row,{status:'needs_reconciliation',last_error_code:'CONTRACT_REVALIDATION_REQUIRED'});
   await db.query("update public.company_seat_orders set status='active' where id=$1",[x.order1]);
   // Fixture-only operator reset; no production recovery RPC is implemented.
   await db.query("update public.billing_seat_reduction_intents set status='pending',last_error_code=null where id=$1",[x.request1]);
  });
  await t.test('only claimed worker can finish; no duplicate claim',async()=>{
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[x.request1,x.claim1]),true);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[x.request1,x.claim2]),false);
   assert.equal(await rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[x.request1,x.claim2,'sub_sched_abc',true]),false);
   await mustReject(()=>rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[x.request1,x.claim1,'bad',true]),'INVALID_STRIPE_SCHEDULE');
   assert.equal(await rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[x.request1,x.claim1,'sub_sched_abc',true]),true);
  });
  await t.test('receipt requires synchronized contract and deduplicates Stripe event',async()=>{
   const r=[x.request1,'evt_aaa111','sub_aaa111','sub_sched_abc','in_aaa111'];
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),'RENEWAL_NOT_DUE');
   await db.query('update public.organization_contracts set seat_limit=5 where organization_id=$1',[x.org1]);
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),'RENEWAL_NOT_DUE');
   // Move only the synthetic, disposable test-clock fixture past its due date.
   await db.query("update public.billing_seat_reduction_intents set effective_at=now()-interval '1 minute' where id=$1",[x.request1]);
   await db.query("update public.organization_contracts set valid_until=now()-interval '1 minute' where organization_id=$1",[x.org1]);
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),'CONTRACT_NOT_SYNCED');
   await db.query("update public.organization_contracts set valid_until=now()+interval '30 days' where organization_id=$1",[x.org1]);
   // A verified invoice for Starter seats cannot activate a Pro contract,
   // even if Stripe's subscription reference and seat count happen to match.
   await db.query("update public.organization_contracts set plan_name='pro' where organization_id=$1",[x.org1]);
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),'CONTRACT_NOT_SYNCED');
   await db.query("update public.organization_contracts set plan_name='starter' where organization_id=$1",[x.org1]);
   // Payment may have completed while a sixth invitation was reserved.
   // The receipt RPC must fail closed under its organization lock,
   // without downgrading occupied/committed seats or adding a receipt.
   await db.query('insert into public.billing_test_reservations values ($1,1)',[x.org1]);
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),'RENEWAL_CAPACITY_EXCEEDED');
   assert.equal((await db.query('select count(*)::integer n from public.billing_seat_reduction_receipts')).rows[0].n,0);
   assert.equal((await db.query('select requested_seats from public.company_seat_orders where id=$1',[x.order1])).rows[0].requested_seats,7);
   await db.query('delete from public.billing_test_reservations where organization_id=$1',[x.org1]);
   // A disabled organization may replay a known receipt later, but cannot
   // register a NEW receipt while disabled.
   await db.query('update public.organizations set active=false where id=$1',[x.org1]);
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),'RENEWAL_ORGANIZATION_INACTIVE');
   await db.query('update public.organizations set active=true where id=$1',[x.org1]);
   // A conflicting simultaneous seat-order edit cannot be silently overwritten.
   await db.query('update public.company_seat_orders set requested_seats=6 where id=$1',[x.order1]);
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),'SEAT_ORDER_CHANGED');
   let receiptCount=(await db.query('select count(*)::integer n from public.billing_seat_reduction_receipts')).rows[0].n;
   assert.equal(receiptCount,0);
   await db.query('update public.company_seat_orders set requested_seats=7 where id=$1',[x.order1]);
   assert.equal(await rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),true);
   const quantities=await db.query('select id,requested_seats from public.company_seat_orders order by id');
   assert.equal(quantities.rows.find(row=>row.id===x.order1).requested_seats,5);
   assert.equal(quantities.rows.find(row=>row.id===x.order2).requested_seats,7);
   assert.equal(await rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),false);
   assert.equal(await rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',[x.request1,'evt_other111','sub_aaa111','sub_sched_abc','in_aaa111']),false);
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',[...r.slice(0,4),'in_wrong']),'RECEIPT_REPLAY_MISMATCH');
   await mustReject(()=>rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',[x.request1,'evt_new111','sub_aaa111','sub_sched_abc','in_new111']),'RENEWAL_ALREADY_APPLIED');
   // A different tenant or later event cannot reuse the same paid invoice,
   // even if the event ID is different; the DB unique constraint rolls back.
   await mustReject(()=>rpc('insert into public.billing_seat_reduction_receipts(stripe_event_id,intent_id,stripe_subscription_id,invoice_id) values ($1,$2,$3,$4)',[
    'evt_cross_tenant111',x.request2,'sub_bbb222','in_aaa111'
   ]),'billing_seat_reduction_receipts_invoice_id_key');
   assert.equal((await db.query('select count(*)::integer n from public.billing_seat_reduction_receipts')).rows[0].n,1);

   // Replays stay safe after an organization's paid coverage expires.
   await db.query("update public.organization_contracts set active=false,valid_until=now()-interval '1 minute' where organization_id=$1",[x.org1]);
   assert.equal(await rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),false);
   assert.equal(await rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',[x.request1,'evt_late222','sub_aaa111','sub_sched_abc','in_aaa111']),false);
   // Replaying the same paid invoice must be harmless even after shutdown.
   await db.query('update public.organizations set active=false where id=$1',[x.org1]);
   assert.equal(await rpc('select public.billing_record_seat_renewal($1,$2,$3,$4,$5) result',r),false);
   await db.query('update public.organizations set active=true where id=$1',[x.org1]);
  });
  await t.test('unknown provider outcome requires reconciliation, never automatic retry',async()=>{
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[x.request2,x.claim2]),true);
   assert.equal(await rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[x.request2,x.claim2,null,false]),true);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[x.request2,x.claim1]),false);
   const row=(await db.query('select status from public.billing_seat_reduction_intents where id=$1',[x.request2])).rows[0];
   assert.equal(row.status,'needs_reconciliation');
  });
  await t.test('known schedule ID is retained when Stripe readback is inconclusive',async()=>{
   // An unknown response must not discard an ID observed from Stripe.
   await db.query("update public.billing_seat_reduction_intents set status='cancelled' where id=$1",[x.request2]);
   const req='b240ea22-2222-4222-8222-222222222223';
   const token='b250ea22-2222-4222-8222-222222222223';
   assert.equal(await rpc(enqueue,args(req,x.org2,x.actor2,'sub_bbb222',5)),req);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[req,token]),true);
   await mustReject(()=>rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[req,token,'not_schedule',false]),'INVALID_STRIPE_SCHEDULE');
   assert.equal(await rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[req,token,'sub_sched_known223',false]),true);
   const state=(await db.query('select status,schedule_id,last_error_code from public.billing_seat_reduction_intents where id=$1',[req])).rows[0];
   assert.deepEqual(state,{status:'needs_reconciliation',schedule_id:'sub_sched_known223',last_error_code:'STRIPE_OUTCOME_UNKNOWN'});
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[req,x.claim1]),false);
  });
  await t.test('verified provider cancellation releases future reserved capacity only through guarded RPC',async()=>{
   // Test the SQL gate ONLY. The independently retrieved Stripe evidence gate
   // is covered by billing-reconcile-cancelled-reduction.test.mjs.
   const request='b240ea22-2222-4222-8222-222222222223';
   const call='select public.billing_release_reconciled_seat_reduction($1,$2,$3,$4,$5) result';
   const good=[request,'sub_bbb222','sub_sched_known223','cus_bbb222',new Date().toISOString()];
   assert.equal(await rpc('select public.billing_future_seat_capacity($1) result',[x.org2]),5);
   await mustReject(()=>rpc(call,[...good.slice(0,3),'cus_other111',good[4]]),'RECONCILIATION_OWNER_MISMATCH');
   await mustReject(()=>rpc(call,[request,good[1],'sub_sched_wrong111',good[3],good[4]]),'RECONCILIATION_OWNER_MISMATCH');
   // Nullable Stripe ownership must fail CLOSED rather than pass SQL's 3VL check.
   await db.query('update public.company_seat_orders set stripe_customer_id=null where id=$1',[x.order2]);
   await mustReject(()=>rpc(call,good),'RECONCILIATION_OWNER_MISMATCH');
   await db.query("update public.company_seat_orders set stripe_customer_id='cus_bbb222' where id=$1",[x.order2]);
   await mustReject(()=>rpc(call,[...good.slice(0,4),'2026-01-01T00:00:00.000Z']),'RECONCILIATION_EVIDENCE_STALE');
   assert.equal(await rpc('select public.billing_future_seat_capacity($1) result',[x.org2]),5);
   assert.equal(await rpc(call,good),true);
   assert.equal(await rpc(call,good),false);
   assert.equal(await rpc('select public.billing_future_seat_capacity($1) result',[x.org2]),7);
   const row=(await db.query('select status,last_error_code from public.billing_seat_reduction_intents where id=$1',[request])).rows[0];
   assert.deepEqual(row,{status:'cancelled',last_error_code:'SCHEDULE_VERIFIED_RELEASED'});
  });
  await t.test('late invitation after Stripe schedule creation flags reconciliation',async()=>{
   // Fixture-only operator override: previous unknown-outcome intent is
   // manually retired before this independent test case.
   await db.query("update public.billing_seat_reduction_intents set status='cancelled' where stripe_subscription_id='sub_bbb222' and status='needs_reconciliation'");
   const req='b240ea22-2222-4222-8222-222222222224';
   const token='b250ea22-2222-4222-8222-222222222224';
   assert.equal(await rpc(enqueue,args(req,x.org2,x.actor2,'sub_bbb222',5)),req);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[req,token]),true);
   // A sixth seat becomes reserved after claim while provider call is in flight.
   await db.query('insert into public.billing_test_reservations values ($1,1)',[x.org2]);
   assert.equal(await rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[req,token,'sub_sched_late222',true]),true);
   const result=(await db.query('select status,schedule_id,last_error_code from public.billing_seat_reduction_intents where id=$1',[req])).rows[0];
   assert.deepEqual(result,{status:'needs_reconciliation',schedule_id:'sub_sched_late222',last_error_code:'RESERVATIONS_CHANGED_AFTER_STRIPE'});
   // A successfully created external schedule must NOT be auto-retried.
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[req,x.claim1]),false);
  });
  await t.test('concurrent changed order after Stripe call requires manual reconciliation',async()=>{
   // Each isolated case manually retires the prior unresolved synthetic intent.
   // This is fixture setup, NOT an administrative recovery function.
   await db.query("update public.billing_seat_reduction_intents set status='cancelled' where stripe_subscription_id='sub_bbb222' and status='needs_reconciliation'");
   await db.query('delete from public.billing_test_reservations where organization_id=$1',[x.org2]);
   const request='b240ea22-2222-4222-8222-222222222226';
   const token='b250ea22-2222-4222-8222-222222222226';
   assert.equal(await rpc(enqueue,args(request,x.org2,x.actor2,'sub_bbb222',5)),request);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[request,token]),true);
   // Subscription sync or plan update may have modified this paid order.
   await db.query('update public.company_seat_orders set requested_seats=6 where id=$1',[x.order2]);
   assert.equal(await rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[request,token,'sub_sched_drift226',true]),true);
   const snapshot=(await db.query('select status,schedule_id,last_error_code from public.billing_seat_reduction_intents where id=$1',[request])).rows[0];
   assert.deepEqual(snapshot,{status:'needs_reconciliation',schedule_id:'sub_sched_drift226',last_error_code:'CONTRACT_CHANGED_AFTER_STRIPE'});
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[request,x.claim1]),false);
   await db.query('update public.company_seat_orders set requested_seats=7 where id=$1',[x.order2]);
  });
  await t.test('owner deactivation during provider call requires reconciliation',async()=>{
   // Synthetic fixture-only operator resolution; real review remains manual.
   await db.query("update public.billing_seat_reduction_intents set status='cancelled' where stripe_subscription_id='sub_bbb222' and status='needs_reconciliation'");
   await db.query('delete from public.billing_test_reservations where organization_id=$1',[x.org2]);
   const req='b240ea22-2222-4222-8222-222222222225';
   const token='b250ea22-2222-4222-8222-222222222225';
   assert.equal(await rpc(enqueue,args(req,x.org2,x.actor2,'sub_bbb222',5)),req);
   assert.equal(await rpc('select public.billing_claim_seat_reduction($1,$2) result',[req,token]),true);
   await db.query("update public.profiles set status='inactive' where id=$1",[x.actor2]);
   assert.equal(await rpc('select public.billing_finish_seat_reduction($1,$2,$3,$4) result',[req,token,'sub_sched_revoked222',true]),true);
   const result=(await db.query('select status,schedule_id,last_error_code from public.billing_seat_reduction_intents where id=$1',[req])).rows[0];
   assert.deepEqual(result,{status:'needs_reconciliation',schedule_id:'sub_sched_revoked222',last_error_code:'CONTRACT_CHANGED_AFTER_STRIPE'});
  });
 }finally{await db.close();}
});
