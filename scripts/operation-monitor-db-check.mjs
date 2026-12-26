import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite();let checks=0;
const check=async(name,fn)=>{await fn();console.log('PASS',name);checks++};
const as=async(role,fn)=>{await db.exec(`begin;set local role ${role}`);try{return await fn()}finally{await db.exec('rollback')}};
try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema storage;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.profiles(id uuid primary key,status text,deleted_at timestamptz);grant select on public.profiles to authenticated;
create table storage.objects(id integer,bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema auth,storage to authenticated,service_role;grant all on storage.objects to authenticated,service_role;
create policy profile_photos_read on storage.objects for select to authenticated using(bucket_id='profile-photos' and name=auth.uid()::text||'/avatar.webp');
create policy profile_photos_insert on storage.objects for insert to authenticated with check(true);
insert into profiles values('00000000-0000-4000-8000-000000000001','active',null),('00000000-0000-4000-8000-000000000002','suspended',null);
insert into storage.objects values(1,'profile-photos','00000000-0000-4000-8000-000000000001/avatar.webp'),(2,'profile-photos','00000000-0000-4000-8000-000000000002/avatar.webp');`);
await db.exec(fs.readFileSync('supabase/migrations/20261021100000_support_operations_monitoring.sql','utf8'));
await check('anonymous and signed-in clients cannot read/write events or call privileged RPCs',async()=>{
for(const role of ['anon','authenticated']){
 await assert.rejects(()=>as(role,()=>db.query('select * from operation_events')));
 await assert.rejects(()=>as(role,()=>db.query('select public.operation_monitor_snapshot()')));
 await assert.rejects(()=>as(role,()=>db.query('select public.purge_operation_events()')));
 await assert.rejects(()=>as(role,()=>db.query("select public.record_operation_event('ticket',503,1,null,null,'production',gen_random_uuid())")));
}});
await check('production snapshot separates previews, rejects unsafe metadata and sees thresholds',async()=>{
await db.exec(`set role service_role;select public.record_operation_event('ticket',503,12,null,null,'production',gen_random_uuid());select public.record_operation_event('ticket',503,1,null,null,'preview',gen_random_uuid());reset role;`);
assert.equal((await db.query('select * from operation_monitor_snapshot()')).rows[0].failures,1);
await assert.rejects(()=>db.query("select public.record_operation_event('ticket',200,1,'email@example.com',null,'production',gen_random_uuid())"));
await assert.rejects(()=>db.query("select public.record_operation_event('password',200,1,null,null,'production',gen_random_uuid())"));
});
await check('retention purges expired telemetry only',async()=>{await db.exec("update operation_events set created_at=now()-interval '31 days' where environment='preview'");assert.equal((await db.query('select purge_operation_events() n')).rows[0].n,1);assert.equal((await db.query('select count(*) n from operation_events')).rows[0].n,1);assert.equal((await db.query('select count(*) n from profiles')).rows[0].n,2);});
await check('private photos reject raw uploads and suspended accounts; active accounts only see own image',async()=>{
for(const [user,count] of [['00000000-0000-4000-8000-000000000001',1],['00000000-0000-4000-8000-000000000002',0]]){
 await as('authenticated',async()=>{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);assert.equal((await db.query('select * from storage.objects')).rows.length,count);await assert.rejects(()=>db.query("insert into storage.objects values(3,'profile-photos',$1)",[user+'/avatar.webp']));});
}});
console.log(`${checks} operation monitor database groups passed`);
}finally{await db.close()}
