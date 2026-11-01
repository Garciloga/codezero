import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
test('restored QA read models preserve private access and owner-only activation RPC',async()=>{
 const db=new PGlite();const owner='11111111-1111-4111-8111-111111111111',learner='22222222-2222-4222-8222-222222222222';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table auth.users(id uuid primary key);create table public.profiles(id uuid primary key,status text,role text,created_at timestamptz default now());create table public.stripe_webhook_events(event_id text primary key);
   grant usage on schema auth to authenticated,service_role;grant select on public.profiles to service_role;
   insert into public.profiles(id,status,role) values('${owner}','active','owner'),('${learner}','active','learner');`);
  await db.exec(await readFile(new URL('../supabase/drafts/qa/nara_qa_missing_read_models.sql',import.meta.url),'utf8'));
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role);
   for(const table of ['site_daily_metrics','activation_events','public_portfolios','owner_lesson_editorial_reviews','account_cancellation_history'])await assert.rejects(()=>db.query('select * from public.'+table),e=>e.code==='42501');
   await assert.rejects(()=>db.query('select * from public.activation_cohorts($1)',[owner]),e=>e.code==='42501');await db.exec('reset role');
  }
  await db.exec('set role service_role');assert.deepEqual((await db.query('select * from public.activation_cohorts($1)',[owner])).rows,[]);
  await assert.rejects(()=>db.query('select * from public.activation_cohorts($1)',[learner]),/FORBIDDEN/);
 }finally{await db.close();}
});
