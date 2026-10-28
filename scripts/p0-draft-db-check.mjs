/**
 * P0 SQL integration gate on a disposable, in-memory PostgreSQL (PGlite).
 * Never connects to Supabase QA/production or Stripe. No real customer data.
 * Usage after npm ci: node scripts/p0-draft-db-check.mjs
 */
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {qaGrantWindow} from './p0-qa-fixtures.mjs';

const db=new PGlite();
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=uuid(1),manager=uuid(2),learner=uuid(3),outsider=uuid(4),inactive=uuid(5),personal=uuid(6);
const org=uuid(20),closedOrg=uuid(21),grantId=uuid(30),teamGrantId=uuid(31);
const {startsAt,endsAt}=qaGrantWindow();
const query=(sql,args=[])=>db.query(sql,args);
const expectDenied=async (description,action,expected)=>{
 if(typeof expected!=='string'||!expected.trim())throw Error('EXPECTED_SQL_ERROR_REQUIRED');
 await assert.rejects(action,error=>{
  assert.match(String(error?.message??error),new RegExp(expected,'i'),description);
  return true;
 });
 checks++;console.log('PASS',description);
};
let checks=0;
const pass=(description)=>{checks++;console.log('PASS',description);};
const createGrant=(actor,id,scope='user',user=learner,organization=null,percent=20,plan='starter')=>
 query('select public.p0_discount_grant_create($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as id',[
  actor,id,scope,user,organization,plan,percent,'test_coupon_20',
  startsAt,endsAt,1]);
const reserve=(actor,grant,request,plan='starter')=>
 query('select public.p0_discount_reserve_checkout($1,$2,$3,$4) id',[actor,grant,request,plan]);
const release=(actor,request)=>
 query('select public.p0_discount_release_checkout($1,$2) released',[actor,request]);
const assign=(actor,target,organization,position='account_manager')=>
 query('select public.set_training_position($1,$2,$3,$4)',[actor,target,organization,position]);

try{
 await db.exec(`
  create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create schema codezero_private;
  grant usage on schema public,auth,codezero_private to authenticated,service_role;
  create table auth.users(id uuid primary key);
  create table public.profiles(
   id uuid primary key references auth.users(id),
   role text not null,status text not null,plan_name text not null,
   deleted_at timestamptz,learning_position_key text
  );
  create table public.organizations(id uuid primary key,active boolean not null);
  create table public.organization_memberships(
   organization_id uuid references public.organizations(id),
   user_id uuid references auth.users(id),role text not null,
   active boolean not null,learning_position_key text,
   primary key(organization_id,user_id)
  );
  create table public.learning_job_profiles(position_key text primary key);
  create table codezero_private.organization_access(
   organization_id uuid,viewer_id uuid,target_id uuid,
   primary key(organization_id,viewer_id,target_id)
  );
  create table public.support_tickets(
   id bigint generated always as identity primary key,
   user_id uuid not null references auth.users(id),
   created_at timestamptz not null default now(),status text not null default 'open'
  );
  insert into auth.users(id) values
   ('${owner}'),('${manager}'),('${learner}'),('${outsider}'),('${inactive}'),('${personal}');
  insert into public.profiles(id,role,status,plan_name) values
   ('${owner}','owner','active','pro'),
   ('${manager}','admin','active','pro'),
   ('${learner}','student','active','starter'),
   ('${outsider}','student','active','starter'),
   ('${inactive}','owner','suspended','pro'),
   ('${personal}','student','active','starter');
  insert into public.organizations(id,active) values
   ('${org}',true),('${closedOrg}',false);
  insert into public.organization_memberships(organization_id,user_id,role,active) values
   ('${org}','${owner}','owner',true),
   ('${org}','${manager}','manager',true),
   ('${org}','${learner}','learner',true),
   ('${org}','${inactive}','learner',true),
   ('${closedOrg}','${outsider}','learner',true);
  insert into public.learning_job_profiles values('account_manager'),('customer_success');
  insert into codezero_private.organization_access values
   ('${org}','${owner}','${learner}'),
   ('${org}','${manager}','${learner}'),
   ('${org}','${manager}','${inactive}');
  insert into public.support_tickets(user_id) values('${learner}');
  -- Service adapters use security-invoker SQL; explicitly grant fake baseline tables.
  grant select,insert,update,delete on all tables in schema public to service_role;
  grant select on all tables in schema codezero_private to service_role;
  grant select on auth.users to service_role;
  grant usage,select on all sequences in schema public to service_role;
  create function public.set_training_position(p_actor uuid,p_user uuid,p_org uuid,p_position text)
   returns void language plpgsql security invoker as $$begin null;end$$;
  grant execute on function public.set_training_position(uuid,uuid,uuid,text) to service_role;
 `);
 await db.exec(readFileSync(new URL('../supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/local_qa_drafts/p0_discount_checkout_reservations.DRAFT.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/local_qa_drafts/p0_position_assignment_guard.DRAFT.sql',import.meta.url),'utf8'));
 pass('three SQL drafts load successfully in disposable PostgreSQL');
 assert.equal((await query('select count(*)::int n from public.support_tickets where plan_at_creation is null')).rows[0].n,1);
 pass('pre-existing tickets remain historically unknown, never backfilled from current plans');

 await db.exec('set role service_role');
 const first=(await createGrant(owner,grantId)).rows[0].id;
 assert.equal(first,grantId);
 assert.equal((await query('select count(*)::int n from public.p0_discount_grant_events')).rows[0].n,1);
 pass('owner creates discount with exactly one audit event');
 // The end timestamp follows the start but has already elapsed; this must
 // fail on server DB time rather than trusting a stale browser validation.
 const expiredStart=new Date(Date.now()-120000).toISOString();
 const expiredEnd=new Date(Date.now()-60000).toISOString();
 await expectDenied('grant creation rejects a promotion with an already elapsed end date',
  ()=>query('select public.p0_discount_grant_create($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[
   owner,uuid(67),'user',learner,null,'starter',20,'test_coupon_20',
   expiredStart,expiredEnd,1]),'INVALID_GRANT');


 assert.equal((await createGrant(owner,grantId)).rows[0].id,grantId);
 assert.equal((await query('select count(*)::int n from public.p0_discount_grant_events')).rows[0].n,1);
 pass('idempotent retry creates no duplicate event');
 const futureGrant=uuid(61);
 await createGrant(owner,futureGrant);
 await query("update public.p0_discount_grants set starts_at=clock_timestamp()+interval '1 day' where id=$1",[futureGrant]);
 await expectDenied('future grant cannot reserve before its start date',
  ()=>reserve(learner,futureGrant,uuid(62)),'DISCOUNT_GRANT_NOT_ELIGIBLE');


 const reservationKey=uuid(50),secondKey=uuid(51),mismatchKey=uuid(52);
 const r1=(await reserve(learner,grantId,reservationKey)).rows[0].id;
 assert.equal((await reserve(learner,grantId,reservationKey)).rows[0].id,r1);
 assert.equal((await query('select count(*)::int n from public.p0_discount_checkout_reservations')).rows[0].n,1);
 pass('idempotent capacity reservation under grant row lock');
 const fullTtl=(await query(
  "select extract(epoch from (expires_at-created_at))::int as seconds from public.p0_discount_checkout_reservations where checkout_request_id=$1",
  [reservationKey])).rows[0].seconds;
 assert.equal(Number(fullTtl),900);
 pass('long-lived discount reservations are limited to exactly 15 minutes');
 const nearExpiryGrant=uuid(65),nearExpiryRequest=uuid(66);
 await createGrant(owner,nearExpiryGrant);
 await query("update public.p0_discount_grants set expires_at=clock_timestamp()+interval '90 seconds' where id=$1",[nearExpiryGrant]);
 await reserve(learner,nearExpiryGrant,nearExpiryRequest);
 const nearExpiry=(await query(
  "select r.expires_at<=g.expires_at as within_grant_window, extract(epoch from (r.expires_at-r.created_at))::int as seconds from public.p0_discount_checkout_reservations r join public.p0_discount_grants g on g.id=r.grant_id where r.checkout_request_id=$1",
  [nearExpiryRequest])).rows[0];
 assert.equal(nearExpiry.within_grant_window,true);
 assert.ok(Number(nearExpiry.seconds)>0&&Number(nearExpiry.seconds)<=90);
 pass('checkout reservation expires no later than the discount grant');

 await expectDenied('reservation cap prevents second checkout while first reservation remains active',()=>reserve(learner,grantId,secondKey),'DISCOUNT_CAPACITY_EXHAUSTED');
 await expectDenied('foreign actor cannot reuse checkout request',()=>reserve(outsider,grantId,reservationKey),'DISCOUNT_NOT_ASSIGNED_TO_USER');
 await expectDenied('checkout request cannot be rebound to wrong plan',()=>reserve(learner,grantId,mismatchKey,'pro'),'DISCOUNT_GRANT_NOT_ELIGIBLE');
 await expectDenied('foreign actor cannot release reservation',()=>release(outsider,reservationKey),'DISCOUNT_RESERVATION_NOT_FOUND');
 assert.equal((await release(learner,reservationKey)).rows[0].released,true);
 assert.equal((await release(learner,reservationKey)).rows[0].released,true);
 const r2=(await reserve(learner,grantId,secondKey)).rows[0].id;
 assert.notEqual(r2,r1);
 pass('release is idempotent and restores capacity to a new request');
 await query("update public.p0_discount_checkout_reservations set created_at=clock_timestamp()-interval '1 hour',expires_at=clock_timestamp()-interval '30 minutes' where checkout_request_id=$1",[secondKey]);
 await expectDenied('expired reservation cannot be replayed',
  ()=>reserve(learner,grantId,secondKey),'DISCOUNT_CHECKOUT_REQUEST_CONFLICT');
 const thirdKey=uuid(53);
 assert.ok((await reserve(learner,grantId,thirdKey)).rows[0].id);
 pass('expired reservation stops consuming capacity without being silently reused');
 await release(learner,thirdKey);
 await query('update public.p0_discount_grants set redemptions=1 where id=$1',[grantId]);
 await expectDenied('captured redemption count keeps capacity exhausted',
  ()=>reserve(learner,grantId,uuid(54)),'DISCOUNT_CAPACITY_EXHAUSTED');
 await query('update public.p0_discount_grants set redemptions=0 where id=$1',[grantId]);



 await expectDenied('replayed identifier with changed grant percent fails',()=>createGrant(owner,grantId,'user',learner,null,35),'IDEMPOTENCY_PAYLOAD_CONFLICT_OR_REVOKED');
 await expectDenied('non-owner cannot issue discount',()=>createGrant(manager,uuid(33)),'OWNER_REQUIRED');
 await expectDenied('suspended owner cannot issue discount',()=>createGrant(inactive,uuid(34)),'OWNER_REQUIRED');
 await expectDenied('nonowner cannot revoke grant',()=>query('select public.p0_discount_grant_revoke($1,$2)',[manager,grantId]),'OWNER_REQUIRED');
 await expectDenied('team grant cannot target inactive organization',()=>createGrant(owner,uuid(35),'team',null,closedOrg),'INVALID_TEAM');
 await expectDenied('invalid percentage cannot be issued',()=>createGrant(owner,uuid(36),'user',learner,null,81),'INVALID_GRANT');

 assert.equal((await createGrant(owner,teamGrantId,'team',null,org)).rows[0].id,teamGrantId);
 pass('active-organization team grant is accepted');
 assert.ok((await reserve(learner,teamGrantId,uuid(56))).rows[0].id);
 pass('team member reserves active-organization promotion');
 await expectDenied('non-member cannot reserve team promotion',
  ()=>reserve(outsider,teamGrantId,uuid(57)),'DISCOUNT_TEAM_MEMBERSHIP_REQUIRED');

 const revoked=await query('select public.p0_discount_grant_revoke($1,$2) as revoked',[owner,grantId]);
 assert.equal(revoked.rows[0].revoked,true);
 await query('select public.p0_discount_grant_revoke($1,$2)',[owner,grantId]);
 assert.equal((await query('select count(*)::int n from public.p0_discount_grant_events where grant_id=$1',[grantId])).rows[0].n,2);
 pass('revocation is atomic and idempotent without repeat audit');
 await expectDenied('revoked discount cannot create a checkout reservation',
  ()=>reserve(learner,grantId,uuid(58)),'DISCOUNT_GRANT_NOT_ELIGIBLE');
 await expectDenied('revoked ID cannot silently be reactivated',()=>createGrant(owner,grantId),'IDEMPOTENCY_PAYLOAD_CONFLICT_OR_REVOKED');
 await expectDenied('outsider cannot revoke someone else\'s grant',()=>query('select public.p0_discount_grant_revoke($1,$2)',[outsider,teamGrantId]),'OWNER_REQUIRED');

 await query('insert into public.support_tickets(user_id) values ($1)',[learner]);
 assert.equal((await query('select plan_at_creation from public.support_tickets order by id desc limit 1')).rows[0].plan_at_creation,'starter');
 await query('update public.profiles set plan_name=$1 where id=$2',['pro',learner]);
 assert.equal((await query('select plan_at_creation from public.support_tickets order by id desc limit 1')).rows[0].plan_at_creation,'starter');
 pass('ticket plan snapshot remains the creation-time plan after upgrade');
 await expectDenied('ticket plan history cannot be overwritten',()=>query('update public.support_tickets set plan_at_creation=$1',['pro']),'TICKET_HISTORY_IMMUTABLE');
 await expectDenied('ticket author cannot be overwritten',()=>query('update public.support_tickets set user_id=$1',[outsider]),'TICKET_HISTORY_IMMUTABLE');

 await expectDenied('company learner cannot self-reassign',()=>assign(learner,learner,org),'COMPANY_POSITION_MANAGER_REQUIRED');
 await expectDenied('company owner cannot self-reassign',()=>assign(owner,owner,org),'COMPANY_POSITION_MANAGER_REQUIRED');
 await expectDenied('nonmanager cannot reassign colleagues',()=>assign(learner,owner,org),'COMPANY_POSITION_MANAGER_REQUIRED');
 await expectDenied('cross-company manager is blocked',()=>assign(manager,outsider,closedOrg),'COMPANY_POSITION_MANAGER_REQUIRED');
 await expectDenied('manager cannot assign a suspended target account',
  ()=>assign(manager,inactive,org),'FORBIDDEN');
 await assign(manager,learner,org);
 assert.equal((await query('select learning_position_key from public.organization_memberships where organization_id=$1 and user_id=$2',[org,learner])).rows[0].learning_position_key,'account_manager');
 pass('authorized manager assigns colleague with explicit org authorization');
 await expectDenied('enterprise learner cannot choose another role by omitting organization',
  ()=>assign(learner,learner,null,'customer_success'),'COMPANY_POSITION_REQUIRES_ORGANIZATION');
 await assign(personal,personal,null,'customer_success');
 assert.equal((await query('select learning_position_key from public.profiles where id=$1',[personal])).rows[0].learning_position_key,'customer_success');
 pass('true individual without company membership may self-select profession');

 await db.exec('reset role;set role authenticated');
 await expectDenied('authenticated cannot list private grants',()=>query('select * from public.p0_discount_grants'),'permission denied');
 await expectDenied('authenticated cannot access checkout reservations',
  ()=>query('select * from public.p0_discount_checkout_reservations'),'permission denied');
 await expectDenied('authenticated cannot reserve promotional capacity',
  ()=>reserve(learner,teamGrantId,uuid(59)),'permission denied');
 await expectDenied('authenticated cannot issue private grants',()=>createGrant(owner,uuid(40)),'permission denied');
 await expectDenied('authenticated cannot call position assignment',()=>assign(manager,learner,org),'permission denied');
 await db.exec('reset role;set role anon');
 await expectDenied('anonymous cannot call assignment',()=>assign(manager,learner,org),'permission denied');
 await db.exec('reset role');

 console.log(JSON.stringify({suite:'garciloga-p0-sql-disposable-v1',checks,pass:checks,fail:0,environment:'in-memory-PGlite',remoteWrites:0}));
}finally{
 await db.close();
}
