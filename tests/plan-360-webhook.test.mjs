import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {syncGarciloga360TestEvent,moduleKeyForLookup} from '../lib/plan-360-webhook.ts';
import {planContextFromRows} from '../lib/plan-layout-context.ts';
import {composeLayout} from '../lib/plan-layout-composer.ts';
const src=p=>fs.readFileSync(p,'utf8');
const ORG='11111111-1111-4111-8111-111111111111';
const sub=(o={})=>({id:'sub_1',status:'active',livemode:false,customer:'cus_1',cancel_at_period_end:false,
 metadata:{scope:'garciloga_360_test',organization_id:ORG,garciloga_360_plan:'growth'},latest_invoice:{status:'paid'},
 items:{data:[{id:'si_1',quantity:12,current_period_end:4102444800,price:{id:'price_1',lookup_key:'gc360_growth_year',unit_amount:54000,currency:'mxn'}}]},...o});
const ev=(o={})=>({id:'evt_1',type:'customer.subscription.updated',created:100,livemode:false,data:{object:{object:'subscription',id:'sub_1',metadata:{scope:'garciloga_360_test'}}},...o});
const fakes=(s=sub())=>{const calls=[];return {calls,stripe:{subscriptions:{retrieve:async()=>s},invoices:{retrieve:async()=>({status:'paid'})}},admin:{rpc:async(fn,args)=>{calls.push([fn,args]);return {data:'applied',error:null};}}};};

test('draft SQL lives outside migrations and inserts valid rows into the real commercial_modules table',async()=>{
 assert.ok(!fs.readdirSync('supabase/migrations').some(f=>f.includes('garciloga_360_test_modules')),'never auto-applied');
 const draft=src('docs/commercial/sql/DRAFT_20261121_garciloga_360_test_modules.sql');
 assert.match(draft,/BORRADOR — NO APLICAR/);
 const table=src('supabase/migrations/20261107090000_commercial_modules_entitlements.sql').match(/create table public\.commercial_modules \([\s\S]*?\n\);/)[0];
 const db=new PGlite();
 try{
  await db.exec(table);await db.exec(draft);await db.exec(draft);// idempotent
  const r=(await db.query("select key,flow,seat_based,entitlement_keys from commercial_modules order by key")).rows;
  assert.deepEqual(r.map(x=>x.key),['plan360_complete_360','plan360_core','plan360_growth','plan360_workforce']);
  assert.ok(r.every(x=>x.flow==='commercial-v1'&&x.seat_based&&x.entitlement_keys.length===1&&x.entitlement_keys[0]===x.key));
 }finally{await db.close();}
});
test('lookup mapping accepts only approved company/individual plans',()=>{
 assert.equal(moduleKeyForLookup('gc360_core_year'),'plan360_core');
 assert.equal(moduleKeyForLookup('gc360_complete_360_month'),'plan360_complete_360');
 for(const k of ['gc360_evil_year','gc_core_month','gc360_core_week',null])assert.equal(moduleKeyForLookup(k),null);
});
test('sync applies the paid test item through commercial_apply_stripe_item',async()=>{
 const f=fakes();
 assert.equal(await syncGarciloga360TestEvent(f.stripe,f.admin,ev()),'applied');
 const [fn,a]=f.calls[0];
 assert.equal(fn,'commercial_apply_stripe_item');
 assert.equal(a.p_module,'plan360_growth');assert.equal(a.p_quantity,12);assert.equal(a.p_status,'active');assert.equal(a.p_livemode,false);assert.equal(a.p_org,ORG);
});
test('unpaid invoice becomes incomplete; deletion becomes canceled',async()=>{
 let f=fakes(sub({latest_invoice:{status:'open'}}));await syncGarciloga360TestEvent(f.stripe,f.admin,ev());assert.equal(f.calls[0][1].p_status,'incomplete');
 f=fakes();await syncGarciloga360TestEvent(f.stripe,f.admin,ev({type:'customer.subscription.deleted'}));assert.equal(f.calls[0][1].p_status,'canceled');
});
test('live events or subscriptions are rejected; foreign scopes ignored; unknown items fail closed',async()=>{
 const f=fakes();
 await assert.rejects(()=>syncGarciloga360TestEvent(f.stripe,f.admin,ev({livemode:true})),/LIVE_EVENT_REJECTED/);
 await assert.rejects(()=>syncGarciloga360TestEvent(fakes(sub({livemode:true})).stripe,f.admin,ev()),/LIVE_SUBSCRIPTION_REJECTED/);
 assert.equal(await syncGarciloga360TestEvent(f.stripe,f.admin,ev({data:{object:{object:'subscription',id:'sub_1',metadata:{scope:'commercial-v1'}}}})),'ignored');
 const bad=fakes(sub({items:{data:[{id:'si_x',quantity:1,current_period_end:1,price:{id:'p',lookup_key:'gc_ai_tutor_month',unit_amount:1,currency:'mxn'}}]}}));
 await assert.rejects(()=>syncGarciloga360TestEvent(bad.stripe,bad.admin,ev()),/UNKNOWN_GARCILOGA_360_ITEM/);
 assert.equal(f.calls.length,0,'nothing written on rejected events');
});
test('plan360 entitlement drives the layout only when the new plans are active',()=>{
 const rows=[{entitlement_key:'plan360_workforce',seat_limit:9,valid_until:'2999-01-01T00:00:00Z',active:true},{entitlement_key:'plan_pro',seat_limit:0,valid_until:'2999-01-01T00:00:00Z',active:true}];
 const c=planContextFromRows(rows,[{entitlement_key:'plan360_workforce',user_id:'u'}],'u',false);
 assert.equal(c.plan,'workforce');assert.equal(c.seats.userHasSeat,true);assert.equal(c.seats.purchased,9);
 assert.equal(planContextFromRows(rows,[],'u',false).seats.userHasSeat,false);
 const AUTH=[{title:'x',items:[['Inicio','/inicio',''],['Cursos','/courses','']]}];
 const base={session:'resolved',organizationId:ORG,...c,role:'owner',flags:{},locale:'es-MX',theme:'system'};
 assert.ok(!composeLayout(AUTH,{...base,proposedPlansActive:true}).sidebar.some(s=>s.module==='academy'),'Workforce excludes Academia');
 assert.ok(composeLayout(AUTH,{...base,proposedPlansActive:false}).sidebar.some(s=>s.module==='academy'),'inactive: legacy rights kept');
});
test('test webhook route is off by default, own secret, rejects live events',()=>{
 const r=src('app/api/garciloga-360/test-webhook/route.ts');
 assert.match(r,/GARCILOGA_360_TEST_WEBHOOK !== '1'/);assert.match(r,/STRIPE_TEST_WEBHOOK_SECRET_GARCILOGA_360/);
 assert.match(r,/if \(event\.livemode\) return new Response/);assert.match(r,/constructEvent/);
 assert.doesNotMatch(r,/STRIPE_WEBHOOK_SECRET[^_]|STRIPE_SECRET_KEY/);
});
