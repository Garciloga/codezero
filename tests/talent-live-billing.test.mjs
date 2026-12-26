import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {integratedFixture,ORG_A,ORG_B,users} from './fixtures/talent-integrated.mjs';
import {liveBillingEnabled,liveStripe,liveTaxReady,assertMode} from '../lib/talent/finance/live.ts';
const on={TALENT_ENABLED:'1',TALENT_LIVE_BILLING_ENABLED:'1',TALENT_LIVE_SCHEMA_APPROVED:'1.0.0',TALENT_LIVE_TAX_VERIFIED:'1'};
test('live has independent adoption, kill switch and key-mode guards',()=>{
 assert.equal(liveBillingEnabled({}),false);assert.equal(liveBillingEnabled(on),true);
 assert.equal(liveBillingEnabled({...on,TALENT_FLAGS_DISABLED:'talent.core'}),false);
 assert.equal(liveBillingEnabled({...on,TALENT_LIVE_SCHEMA_APPROVED:'qa'}),false);
 assert.throws(()=>liveStripe({...on,STRIPE_SECRET_KEY:'sk_test_fixture'}));
 assert.throws(()=>assertMode({livemode:false},true));assert.throws(()=>assertMode({livemode:true},false));
});
test('automatic tax blocks pending settings, missing/expired registrations and mixed Stripe modes',async()=>{
 const stripe=(status,regs)=>({tax:{settings:{retrieve:async()=>({livemode:true,status})},registrations:{list:async()=>({data:regs,has_more:false})}}});
 await assert.rejects(liveTaxReady(stripe('pending',[])),/TAX_REGISTRATION_REQUIRED/);
 await assert.rejects(liveTaxReady(stripe('active',[])),/TAX_REGISTRATION_REQUIRED/);
 await assert.rejects(liveTaxReady(stripe('active',[{country:'MX',active_from:0,expires_at:1}])),/TAX_REGISTRATION_REQUIRED/);
 await liveTaxReady(stripe('active',[{country:'MX',active_from:0,expires_at:null}]));
});
test('company enrollment is owner-only, idempotent and grants no access before verified payment',async()=>{
 const f=await integratedFixture();
 try{
  await f.db.exec(readFileSync('scripts/talent-live/schema.sql','utf8'));
  const enroll=actor=>f.as(null,'select talent_live_enroll_v1($1,$2,$3) r',[ORG_A,actor,'talent-billing-v1'],'service_role');
  await assert.rejects(enroll(users.ownerB),/TALENT_FORBIDDEN/);
  await assert.rejects(enroll(users.hmA),/TALENT_FORBIDDEN/);
  const a=(await enroll(users.ownerA)).rows[0].r;assert.ok(a.clientId);
  assert.equal((await enroll(users.ownerA)).rows[0].r.clientId,a.clientId);
  assert.equal((await f.as(null,'select talent_live_activate_v1($1,$2,$3,$4) r',[ORG_A,'cus_live_fixture','sub_live_fixture','in_live_fixture'],'service_role')).rows[0].r,false);
  assert.equal((await f.as(users.ownerA,'select * from talent_clients where id=$1',[a.clientId])).rows.length,0,'no grant to the new customer before paid fulfillment');
  await assert.rejects(f.as(users.candidateA,'select * from talent_live_accounts'),/permission denied/);
  await f.db.query('insert into talent_finance_customers values($1,$2,$3)',[ORG_A,a.clientId,'cus_live_fixture']);
  await f.db.query("insert into talent_finance_subscriptions(organization_id,client_id,plan,channel,interval,stripe_customer_id,price_id,stripe_subscription_id,status,current_period_end) values($1,$2,'desk','standalone','month','cus_live_fixture','price_fixture','sub_live_fixture','active',extract(epoch from now())::bigint+86400)",[ORG_A,a.clientId]);
  assert.equal((await f.as(null,'select talent_live_activate_v1($1,$2,$3,$4) r',[ORG_A,'cus_live_fixture','sub_live_fixture','in_live_fixture'],'service_role')).rows[0].r,false,'active state alone does not activate service');
  await f.db.query("insert into talent_finance_receipts(stripe_invoice_id,organization_id,net_cents,tax_cents,gross_cents) values('in_live_fixture',$1,100,16,116)",[ORG_A]);
  const activate=()=>f.as(null,'select talent_live_activate_v1($1,$2,$3,$4) r',[ORG_A,'cus_live_fixture','sub_live_fixture','in_live_fixture'],'service_role');
  assert.equal((await activate()).rows[0].r,true);assert.equal((await activate()).rows[0].r,true);
  assert.equal((await f.as(users.ownerA,'select * from talent_clients where id=$1',[a.clientId])).rows.length,1);
  await f.db.query("update talent_finance_subscriptions set status='past_due' where organization_id=$1",[ORG_A]);
  assert.equal((await f.as(users.ownerA,'select * from talent_clients where id=$1',[a.clientId])).rows.length,0,'past due removes staff data access');

 }finally{await f.close();}
});
