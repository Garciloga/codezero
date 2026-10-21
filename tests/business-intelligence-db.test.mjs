import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// Runs the production BI migration on PostgreSQL (PGlite) over minimal source-domain
// stubs, then checks producer output and multi-tenant RLS with real role switching.
const migration=readFileSync(new URL('../supabase/migrations/20261021180000_business_intelligence_v1.sql',import.meta.url),'utf8');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ORG_A=id(101),ORG_B=id(102),ORG_OFF=id(103);
const OWNER_A=id(1),ADMIN_A=id(2),LEARNER_A=id(3),MANAGER_A=id(4),EX_OWNER_A=id(5),OWNER_B=id(6),SUSPENDED_ADMIN_A=id(7),OWNER_OFF=id(8),OUTSIDER=id(9);

const db=new PGlite();
const today=(await db.query(`select (now() at time zone 'utc')::date::text d`)).rows[0].d;
const shift=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const yesterday=shift(-1),twoDaysAgo=shift(-2);

await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; grant usage on schema auth to anon,authenticated,service_role;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create schema codezero_private; grant usage on schema codezero_private to authenticated,service_role;
 grant usage on schema public to anon,authenticated,service_role;
 create type public.profile_status as enum('active','suspended','cancelled');
 create table public.profiles(id uuid primary key references auth.users,status public.profile_status not null default 'active');
 create table public.organizations(id uuid primary key,name text not null,active boolean not null default true);
 create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid references auth.users,role text not null,active boolean not null default true,primary key(organization_id,user_id));
 -- Source tables keep RLS on with no policies, like production, to prove the
 -- definer helper and producer do not depend on caller visibility.
 alter table public.profiles enable row level security;
 alter table public.organizations enable row level security;
 alter table public.organization_memberships enable row level security;
 create table public.platform_usage_daily(user_id uuid,day date,section text,clicks integer default 0,visits integer default 0,primary key(user_id,day,section));
 create table public.support_tickets(id bigint generated always as identity primary key,user_id uuid,created_at timestamptz not null,resolved_at timestamptz);
 create table public.company_seat_orders(id uuid primary key default gen_random_uuid(),organization_id uuid unique,status text not null);
 create table public.organization_contracts(organization_id uuid primary key,active boolean not null,valid_until timestamptz not null);
 insert into auth.users select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,9) n;
 insert into public.profiles(id,status) select id,'active' from auth.users;
 update public.profiles set status='suspended' where id='${SUSPENDED_ADMIN_A}';
 insert into public.organizations values('${ORG_A}','Empresa A',true),('${ORG_B}','Empresa B',true),('${ORG_OFF}','Empresa inactiva',false);
 insert into public.organization_memberships values
  ('${ORG_A}','${OWNER_A}','owner',true),('${ORG_A}','${ADMIN_A}','admin',true),('${ORG_A}','${LEARNER_A}','learner',true),
  ('${ORG_A}','${MANAGER_A}','manager',true),('${ORG_A}','${EX_OWNER_A}','owner',false),('${ORG_A}','${SUSPENDED_ADMIN_A}','admin',true),
  ('${ORG_B}','${OWNER_B}','owner',true),('${ORG_OFF}','${OWNER_OFF}','owner',true);
 insert into public.platform_usage_daily values
  ('${OWNER_A}','${yesterday}','dashboard',3,2),('${OWNER_A}','${yesterday}','learning',5,1),
  ('${LEARNER_A}','${yesterday}','learning',10,4),('${SUSPENDED_ADMIN_A}','${yesterday}','learning',50,50),
  ('${OWNER_B}','${yesterday}','dashboard',1,1),('${LEARNER_A}','${twoDaysAgo}','learning',2,2);
 insert into public.support_tickets(user_id,created_at,resolved_at) values
  ('${LEARNER_A}','${yesterday}T10:00:00Z','${yesterday}T23:59:59Z'),
  ('${LEARNER_A}','${yesterday}T23:59:59.999Z',null),
  ('${MANAGER_A}','${shift(-3)}T12:00:00Z','${yesterday}T00:00:00Z'),
  ('${OWNER_B}','${today}T00:00:00Z',null),
  ('${OUTSIDER}','${yesterday}T12:00:00Z',null);
 insert into public.company_seat_orders(organization_id,status) values('${ORG_A}','active'),('${ORG_B}','inactive');
 insert into public.organization_contracts values('${ORG_A}',true,'${today}T00:00:01Z'),('${ORG_B}',true,'${yesterday}T12:00:00Z');
`);
await db.exec(migration);
// Connectors were seeded with today's coverage; open them for the test window.
await db.exec(`update public.bi_source_connectors set covered_from='${shift(-3)}' where enabled`);

async function as(role,user,fn){
 await db.exec(`begin; set local role ${role}; set local "request.jwt.claim.sub"='${user??''}';`);
 try{const r=await fn();await db.exec('commit');return r;}catch(e){await db.exec('rollback');throw e;}
}
async function rejects(fn,pattern){
 let error;try{await fn();}catch(e){error=e;}
 assert.ok(error,'expected rejection');
 if(pattern)assert.match(error.message,pattern);
}
const refresh=day=>as('service_role',null,()=>db.query('select public.bi_refresh_daily_metrics($1::date) n',[day]));
const metrics=async(org,day)=>Object.fromEntries((await db.query(
 `select metric,value::int from public.bi_daily_metrics_v1 where organization_id=$1 and day=$2 order by metric`,[org,day])).rows.map(r=>[r.metric,r.value]));

test('daily producer computes real HR, usage, support and finance metrics per organization',async()=>{
 const {rows}=await refresh(yesterday);
 assert.ok(rows[0].n>0);
 assert.deepEqual(await metrics(ORG_A,yesterday),{
  active_employees:5,          // active memberships, regardless of role
  activity_events:25,          // visits+clicks of registered members (suspended excluded)
  daily_active_users:2,        // owner + learner
  paid_subscriptions:2,        // active seat order + contract valid through end of day
  registered_users:4,          // active members with an active profile
  revenue_cents:0,
  tickets_created:2,
  tickets_resolved:2
 });
 const b=await metrics(ORG_B,yesterday);
 assert.equal(b.daily_active_users,1);
 assert.equal(b.tickets_created,0,'ticket created today belongs to the next day');
 assert.equal(b.paid_subscriptions,0,'inactive order and expired contract are not paid subscriptions');
 assert.deepEqual(await metrics(ORG_OFF,yesterday),{},'inactive organizations are never produced');
 assert.equal('active_customers' in await metrics(ORG_A,yesterday),false,'disabled CRM connector stays unknown, not zero');
});

test('finance ledger is MXN-only and attributed to the paid UTC day',async()=>{
 await db.exec(`insert into public.bi_finance_payments(stripe_invoice_id,organization_id,amount_cents,currency,paid_at) values
  ('in_a1','${ORG_A}',149900,'mxn','${yesterday}T05:00:00Z'),('in_a2','${ORG_A}',100,'usd','${yesterday}T06:00:00Z'),
  ('in_a3','${ORG_A}',50000,'mxn','${today}T00:00:00Z'),('in_b1','${ORG_B}',7,'mxn','${yesterday}T23:00:00Z')`);
 await refresh(yesterday);
 assert.equal((await metrics(ORG_A,yesterday)).revenue_cents,149900);
 assert.equal((await metrics(ORG_B,yesterday)).revenue_cents,7);
});

test('refresh is idempotent, logged, and limited to completed days in the correction window',async()=>{
 const before=(await db.query('select count(*)::int c from public.bi_daily_metrics_v1')).rows[0].c;
 await refresh(yesterday);
 assert.equal((await db.query('select count(*)::int c from public.bi_daily_metrics_v1')).rows[0].c,before);
 await rejects(()=>refresh(today),/BI_DAY_NOT_COMPLETE/);
 await rejects(()=>refresh(shift(-4)),/BI_DAY_OUTSIDE_REFRESH_WINDOW/);
 const runs=(await db.query(`select status,sources from public.bi_refresh_runs where day=$1`,[yesterday])).rows;
 assert.ok(runs.length>=3&&runs.every(r=>r.status==='succeeded'));
 assert.deepEqual(runs[0].sources,['hr','usage','support','finance']);
});

test('older days only recompute flows; snapshots are never back-dated',async()=>{
 await refresh(twoDaysAgo);
 const old=await metrics(ORG_A,twoDaysAgo);
 assert.deepEqual(Object.keys(old).sort(),['activity_events','revenue_cents','tickets_created','tickets_resolved']);
 assert.equal(old.activity_events,4);
});

test('CRM connector produces active customers only once enabled and its table exists',async()=>{
 await db.exec(`update public.bi_source_connectors set enabled=true,covered_from='${shift(-3)}' where source='crm'`);
 await refresh(yesterday);
 assert.equal('active_customers' in await metrics(ORG_A,yesterday),false);
 await db.exec(`create table public.crm_accounts(id uuid primary key default gen_random_uuid(),organization_id uuid not null,lifecycle text not null);
  insert into public.crm_accounts(organization_id,lifecycle) values('${ORG_A}','customer'),('${ORG_A}','customer'),('${ORG_A}','prospect'),('${ORG_B}','customer');`);
 await refresh(yesterday);
 assert.equal((await metrics(ORG_A,yesterday)).active_customers,2);
 assert.equal((await metrics(ORG_B,yesterday)).active_customers,1);
});

const visible=(user,relation='public.organization_bi_daily_v1')=>as(user?'authenticated':'anon',user,async()=>
 (await db.query(`select distinct organization_id from ${relation} order by 1`)).rows.map(r=>r.organization_id));

test('multi-tenant RLS matrix: only active owner/admin of an active organization reads its rows',async()=>{
 for(const relation of ['public.organization_bi_daily_v1','public.bi_daily_metrics_v1']){
  assert.deepEqual(await visible(OWNER_A,relation),[ORG_A],relation);
  assert.deepEqual(await visible(ADMIN_A,relation),[ORG_A],relation);
  assert.deepEqual(await visible(OWNER_B,relation),[ORG_B],relation);
  for(const user of [LEARNER_A,MANAGER_A,EX_OWNER_A,SUSPENDED_ADMIN_A,OWNER_OFF,OUTSIDER])
   assert.deepEqual(await visible(user,relation),[],relation+' '+user);
 }
 await rejects(()=>visible(null),/permission denied/);
 // Guessing another organization's id never helps.
 const guessed=await as('authenticated',OWNER_A,()=>db.query('select count(*)::int c from public.organization_bi_daily_v1 where organization_id=$1',[ORG_B]));
 assert.equal(guessed.rows[0].c,0);
});

test('authenticated users cannot write BI data, read producer tables, or run the producer',async()=>{
 await rejects(()=>as('authenticated',OWNER_A,()=>db.exec(`insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value) values('${ORG_A}','${shift(-2)}','overall','tickets_created',1)`)),/permission denied/);
 await rejects(()=>as('authenticated',OWNER_A,()=>db.exec(`update public.bi_daily_metrics_v1 set value=0`)),/permission denied/);
 for(const table of ['bi_finance_payments','bi_refresh_runs','bi_source_connectors'])
  await rejects(()=>as('authenticated',OWNER_A,()=>db.query(`select * from public.${table}`)),/permission denied/);
 await rejects(()=>as('authenticated',OWNER_A,()=>db.query(`select public.bi_refresh_daily_metrics('${yesterday}')`)),/permission denied/);
 await rejects(()=>as('anon',null,()=>db.query(`select public.bi_record_refresh_failure('${yesterday}','x')`)),/permission denied/);
});

test('read model rejects cohorts, unknown metrics, and unsafe integers',async()=>{
 const insert=(segment,metric,value)=>db.exec(`insert into public.bi_daily_metrics_v1(organization_id,day,segment,metric,value) values('${ORG_A}','${shift(-3)}','${segment}','${metric}',${value})`);
 await rejects(()=>insert('team_a','tickets_created',1),/bi_segment_check/);
 await rejects(()=>insert('overall','salaries',1),/bi_metric_check/);
 await rejects(()=>insert('overall','tickets_created',9007199254740992),/bi_nonnegative_check/);
 await rejects(()=>insert('overall','tickets_created',-1),/bi_nonnegative_check/);
});
