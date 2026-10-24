import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const migration=readFileSync(new URL('../supabase/migrations/20261021100000_bi_read_model_v1.sql',import.meta.url),'utf8');
const owner='11111111-1111-4111-8111-111111111111',member='22222222-2222-4222-8222-222222222222';
const orgA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',orgB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
async function setup(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  grant usage on schema public to anon,authenticated,service_role;
  create schema auth;grant usage on schema auth to authenticated,service_role;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create table public.profiles(id uuid primary key,status text);
  create table public.organizations(id uuid primary key,active boolean);
  create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,role text);
  grant select on public.profiles,public.organizations,public.organization_memberships to authenticated;
  insert into public.profiles values('${owner}','active'),('${member}','active');
  insert into public.organizations values('${orgA}',true),('${orgB}',true);
  insert into public.organization_memberships values('${orgA}','${owner}',true,'owner'),('${orgA}','${member}',true,'learner');`);
 return db;
}
const asUser=async(db,id)=>{await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`);};

test('BI read-model migration applies twice and stores only org-total rows',async()=>{
 const db=await setup();
 try{
  await db.exec(migration);
  await db.exec(migration);
  await db.exec(`insert into public.bi_daily_metrics_v1 values('${orgA}','2026-10-01','overall','registered_users',5),('${orgB}','2026-10-01','overall','registered_users',9);`);
  await assert.rejects(db.exec(`insert into public.bi_daily_metrics_v1 values('${orgA}','2026-10-01','team-1','registered_users',1);`),/bi_segment_check/);
  await assert.rejects(db.exec(`insert into public.bi_daily_metrics_v1 values('${orgA}','2026-10-02','overall','made_up',1);`),/bi_metric_check/);
 }finally{await db.close();}
});

test('view returns only the caller org for active owners/admins; members and anon see nothing',async()=>{
 const db=await setup();
 try{
  await db.exec(migration);
  await db.exec(`insert into public.bi_daily_metrics_v1 values('${orgA}','2026-10-01','overall','registered_users',5),('${orgB}','2026-10-01','overall','registered_users',9);`);
  await asUser(db,owner);
  const own=await db.query('select organization_id,value from public.organization_bi_daily_v1 order by organization_id');
  assert.deepEqual(own.rows.map(r=>[r.organization_id,Number(r.value)]),[[orgA,5]]);
  await assert.rejects(db.exec(`insert into public.bi_daily_metrics_v1 values('${orgA}','2026-10-03','overall','registered_users',1);`),/permission denied/i);
  await db.exec('reset role');
  await asUser(db,member);
  assert.equal((await db.query('select 1 from public.organization_bi_daily_v1')).rows.length,0);
  await db.exec('reset role;set role anon');
  await assert.rejects(db.query('select 1 from public.organization_bi_daily_v1'),/permission denied/i);
 }finally{await db.close();}
});
