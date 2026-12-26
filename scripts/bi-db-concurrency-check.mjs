// Concurrency check for the BI producer against a real PostgreSQL server.
// Usage: BI_PG_DSN=postgresql://... node scripts/bi-db-concurrency-check.mjs
// Needs psql on PATH and a disposable database (the script creates stub source tables).
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const dsn=process.env.BI_PG_DSN;
if(!dsn){console.error('Set BI_PG_DSN to a disposable database');process.exit(2);}
const psql=(sql,extra=[])=>new Promise((resolve,reject)=>{
 const child=spawn('psql',[dsn,'-v','ON_ERROR_STOP=1','-qAtX',...extra,'-c',sql]);
 let out='',err='';
 child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);
 child.on('close',code=>code===0?resolve(out.trim()):reject(Error(err.trim())));
});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ORGS=20,USERS_PER_ORG=50,WORKERS=12;

await psql(`
 drop schema if exists public cascade; create schema public;
 drop schema if exists auth cascade; drop schema if exists codezero_private cascade;
 do $$begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
 end$$;
 create schema auth; grant usage on schema auth to anon,authenticated,service_role;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create schema codezero_private; grant usage on schema codezero_private to authenticated,service_role;
 grant usage on schema public to anon,authenticated,service_role;
 create table public.profiles(id uuid primary key references auth.users,status text not null default 'active');
 create table public.organizations(id uuid primary key,name text not null,active boolean not null default true);
 create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid references auth.users,role text not null,active boolean not null default true,primary key(organization_id,user_id));
 create table public.platform_usage_daily(user_id uuid,day date,section text,clicks integer default 0,visits integer default 0,primary key(user_id,day,section));
 create table public.support_tickets(id bigint generated always as identity primary key,user_id uuid,created_at timestamptz not null,resolved_at timestamptz);
 create table public.company_seat_orders(id uuid primary key default gen_random_uuid(),organization_id uuid unique,status text not null);
 create table public.organization_contracts(organization_id uuid primary key,active boolean not null,valid_until timestamptz not null);
 insert into public.organizations select ('00000000-0000-4000-8000-'||lpad((1000+o)::text,12,'0'))::uuid,'Org '||o,true from generate_series(1,${ORGS}) o;
 insert into auth.users select ('00000000-0000-4000-8000-'||lpad(u::text,12,'0'))::uuid from generate_series(1,${ORGS*USERS_PER_ORG}) u;
 insert into public.profiles(id) select id from auth.users;
 insert into public.organization_memberships
  select ('00000000-0000-4000-8000-'||lpad((1000+1+(u-1)/${USERS_PER_ORG})::text,12,'0'))::uuid,
   ('00000000-0000-4000-8000-'||lpad(u::text,12,'0'))::uuid,
   case when (u-1)%${USERS_PER_ORG}=0 then 'owner' else 'learner' end,true
  from generate_series(1,${ORGS*USERS_PER_ORG}) u;
 insert into public.platform_usage_daily
  select id,(now() at time zone 'utc')::date-1,'learning',3,2 from auth.users where right(id::text,1)::int%2=0;
 insert into public.support_tickets(user_id,created_at)
  select id,((now() at time zone 'utc')::date-1)::timestamp at time zone 'utc'+interval '1 hour' from auth.users where right(id::text,1)='7';
`);
await psql(readFileSync(new URL('../supabase/migrations/20261021180000_business_intelligence_v1.sql',import.meta.url),'utf8'));
const yesterday=await psql(`select ((now() at time zone 'utc')::date-1)::text`);
// Connectors are seeded with coverage from the migration day; open the test window.
await psql(`update public.bi_source_connectors set covered_from='${yesterday}' where enabled`);
const refresh=`set role service_role; select public.bi_refresh_daily_metrics('${yesterday}')`;

// 1) Overlapping scheduler runs while source data keeps changing.
const writers=Array.from({length:WORKERS},()=>psql(refresh));
const churn=psql(`insert into public.support_tickets(user_id,created_at)
 select id,((now() at time zone 'utc')::date-1)::timestamp at time zone 'utc'+interval '2 hours' from auth.users where right(id::text,1)='3'`);
const results=await Promise.allSettled([...writers,churn]);
const failed=results.filter(r=>r.status==='rejected');
assert.deepEqual(failed.map(f=>f.reason.message),[],'no deadlock or unique violation');
console.log('PASS',WORKERS,'concurrent refreshes completed without errors');

const duplicates=await psql(`select count(*) from (select 1 from public.bi_daily_metrics_v1 group by organization_id,day,segment,metric having count(*)>1) d`);
assert.equal(duplicates,'0');
assert.equal(await psql(`select count(*) from public.bi_daily_metrics_v1 where day='${yesterday}'`),String(ORGS*8));
const runs=await psql(`select count(*) from public.bi_refresh_runs where day='${yesterday}' and status='succeeded'`);
assert.equal(runs,String(WORKERS));
console.log('PASS no duplicate facts; every run logged');

// 2) Serialized result equals a fresh recompute once the churn has settled.
const snapshot=()=>psql(`select string_agg(organization_id||metric||value,',' order by organization_id,metric) from public.bi_daily_metrics_v1 where day='${yesterday}'`);
await psql(refresh);
const settled=await snapshot();
await psql(refresh);
assert.equal(await snapshot(),settled,'refresh is deterministic');
const tickets=await psql(`select sum(value) from public.bi_daily_metrics_v1 where day='${yesterday}' and metric='tickets_created'`);
assert.equal(tickets,String(await psql(`select count(*) from public.support_tickets`)));
console.log('PASS final state is deterministic and reconciles with the source tickets');

// 3) Readers under RLS during refreshes always see a complete, tenant-scoped set.
const owner=id(1),org=id(1001);
const read=()=>psql(`begin; set local role authenticated; set local "request.jwt.claim.sub"='${owner}';
 select count(*)||':'||count(distinct organization_id)||':'||min(organization_id::text) from public.organization_bi_daily_v1 where day='${yesterday}'; commit;`);
const reads=await Promise.all([...Array.from({length:WORKERS},()=>read()),...Array.from({length:4},()=>psql(refresh))]);
for(const value of reads.slice(0,WORKERS))assert.equal(value,`8:1:${org}`);
console.log('PASS concurrent RLS readers see exactly one organization and all 8 daily facts');
