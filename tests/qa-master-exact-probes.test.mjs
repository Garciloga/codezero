import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
test('exact QA probes enforce identity and role boundaries and roll ledger writes back',async()=>{
 const db=new PGlite();const learner='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222',run='20261101-1234567890';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema codezero_private;
   create table auth.users(id uuid primary key,email text);create table codezero_private.detroid_attempts(id text,owner_id uuid);
   create table public.finance_entries(id uuid,request_key uuid);create table public.finance_mutations_v2(request_key uuid);create table public.admin_audit_log(target_id text,action text);
   create function public.finance_actor_allowed_v2(uuid,text) returns boolean language sql as $$select $1='${owner}'::uuid$$;
   create function public.finance_create_entry_v2(uuid,uuid,jsonb) returns uuid language plpgsql as $$declare entry uuid;begin select id into entry from public.finance_entries where request_key=$2;if entry is not null then return entry;end if;entry=gen_random_uuid();insert into public.finance_entries values(entry,$2);insert into public.finance_mutations_v2 values($2);insert into public.admin_audit_log values(entry::text,'finance_entry_created_v2');return entry;end$$;`);
  await db.query('insert into auth.users values($1,$2),($3,$4)',[learner,'nara-qa-'+run+'-learner@example.invalid',owner,'nara-qa-'+run+'-owner@example.invalid']);
  await db.query('insert into codezero_private.detroid_attempts values($1,$2),($3,$4)',['nara-'+run,learner,'unrelated-attempt',owner]);
  await db.exec(await readFile(new URL('../supabase/drafts/qa/nara_qa_exact_probes.sql',import.meta.url),'utf8'));
  for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(()=>db.query('select public.nara_qa_cleanup_attempt($1,$2,$3)',[learner,run,'nara-'+run]),e=>e.code==='42501');await db.exec('reset role');}
  await db.exec('set role service_role');
  await assert.rejects(()=>db.query('select public.nara_qa_cleanup_attempt($1,$2,$3)',[owner,run,'nara-'+run]),/QA_FIXTURE_REQUIRED/);
  await assert.rejects(()=>db.query('select public.nara_qa_cleanup_attempt($1,$2,$3)',[learner,run,'unrelated-attempt']),/QA_FIXTURE_REQUIRED/);
  assert.equal((await db.query('select public.nara_qa_cleanup_attempt($1,$2,$3) ok',[learner,run,'nara-'+run])).rows[0].ok,true);
  const result=(await db.query('select public.nara_qa_finance_probe($1,$2,$3) result',[owner,learner,run])).rows[0].result;assert.equal(result.passed,true);assert.equal(result.transaction,'rolled_back');
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from codezero_private.detroid_attempts')).rows[0].n,1);
  for(const table of ['finance_entries','finance_mutations_v2','admin_audit_log'])assert.equal((await db.query('select count(*)::int n from public.'+table)).rows[0].n,0);
 }finally{await db.close();}
});
