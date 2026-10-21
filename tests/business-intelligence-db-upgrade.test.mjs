import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// Mirrors garciloga-qa: the review candidate is already applied and some source
// tables (platform_usage_daily, company_seat_orders) do not exist.
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const migration=file('../supabase/migrations/20261021180000_business_intelligence_v1.sql');
const review=file('../docs/business-intelligence/schema-review.sql');
const ORG='00000000-0000-4000-8000-000000000101',OWNER='00000000-0000-4000-8000-000000000001';

test('migration upgrades the review candidate and skips missing sources without inventing zeros',async()=>{
 const db=new PGlite();
 await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; grant usage on schema auth to anon,authenticated,service_role;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create schema codezero_private; grant usage on schema codezero_private to authenticated,service_role;
  grant usage on schema public to anon,authenticated,service_role;
  create type public.account_status as enum('active','suspended');
  create table public.profiles(id uuid primary key references auth.users,status public.account_status not null default 'active');
  create table public.organizations(id uuid primary key,name text not null,active boolean not null default true);
  create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid references auth.users,role text not null,active boolean not null default true,primary key(organization_id,user_id));
  create table public.support_tickets(id bigint generated always as identity primary key,user_id uuid,created_at timestamptz not null,resolved_at timestamptz);
  create table public.organization_contracts(organization_id uuid primary key,active boolean not null,valid_until timestamptz not null);
  insert into auth.users values('${OWNER}'); insert into public.profiles(id) values('${OWNER}');
  insert into public.organizations values('${ORG}','Empresa A',true);
  insert into public.organization_memberships values('${ORG}','${OWNER}','owner',true);
  insert into public.support_tickets(user_id,created_at) values('${OWNER}',(now() at time zone 'utc')::date-1+time '12:00');`);
 await db.exec(review);
 await db.exec(migration);
 await db.exec(`update public.bi_source_connectors set covered_from=(now() at time zone 'utc')::date-1 where enabled`);
 const policies=(await db.query(`select count(*)::int c from pg_policies where tablename='bi_daily_metrics_v1'`)).rows[0].c;
 assert.equal(policies,1);
 await db.exec(`begin; set local role service_role; select public.bi_refresh_daily_metrics((now() at time zone 'utc')::date-1); commit;`);
 const metrics=(await db.query(`select metric,value::int from public.bi_daily_metrics_v1 order by metric`)).rows.map(r=>r.metric+'='+r.value);
 assert.deepEqual(metrics,['active_employees=1','revenue_cents=0','tickets_created=1','tickets_resolved=0']);
 const run=(await db.query(`select sources from public.bi_refresh_runs`)).rows[0];
 assert.deepEqual(run.sources,['hr','support','finance']);
 const seen=await db.transaction(async tx=>{await tx.exec(`set local role authenticated; set local "request.jwt.claim.sub"='${OWNER}'`);return (await tx.query('select count(*)::int c from public.organization_bi_daily_v1')).rows[0].c;});
 assert.equal(seen,4);
});
