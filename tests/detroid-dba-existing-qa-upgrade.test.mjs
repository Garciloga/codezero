import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

// Git for Windows may check out .sql fixtures with CRLF. PostgreSQL persists
// PL/pgSQL function bodies verbatim, so a CRLF checkout changes pg_proc.prosrc
// and its MD5 without changing any SQL logic. Canonicalize ONLY test inputs;
// deployed QA fingerprint checks remain strict and unchanged.
async function loadSqlFixture(url){
 return (await readFile(url,'utf8')).replace(/\r\n?/g,'\n');
}
const baseline=await loadSqlFixture(new URL('./fixtures/detroid_attempt_store_qa_before_upgrade.sql',import.meta.url));
const migration=await loadSqlFixture(new URL('../supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql',import.meta.url));
const rollback=await loadSqlFixture(new URL('../supabase/qa/rollback_drafts/detroid_attempt_store_qa_upgrade_rollback.DRAFT.sql',import.meta.url));
const historic=[
 ['20261026204828','20261026204828_detroid_personal_evidence_qa_20261026.history.sql'],
 ['20261026212756','20261026212756_detroid_feedback_reader_qa_20261026.history.sql'],
 ['20261026215000','20261026215000_detroid_attempt_index_qa_20261026.history.sql']
];
const originalHistory=await Promise.all(historic.map(async([version,name])=>[
 version,await loadSqlFixture(new URL('../supabase/qa/legacy_history/'+name,import.meta.url))
]));
const actor='00000000-0000-4000-8000-000000000071';
const id='qa-upgrade-fixture-71';
const command={requestId:'legacy_1',node:'request',choice:'promise',reason:'Evidence persisted before schema upgrade.',confidence:70,assistance:'independent'};
const initial={id,ownerId:actor,organizationId:null,scenarioId:'account-in-risk',scenarioVersion:1,company:'QA before upgrade',revision:0,commands:[]};

async function dbFixture(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create table public.profiles(id uuid primary key,status text not null);
  grant usage on schema public to service_role;grant select,update on public.profiles to service_role;
  insert into public.profiles values ('${actor}','active');
  create schema supabase_migrations;
  create table supabase_migrations.schema_migrations(version text primary key,name text not null,statements text[] not null default '{}');
  insert into supabase_migrations.schema_migrations(version,name) values
   ('20261026204828','detroid_personal_evidence_qa_20261026'),
   ('20261026212756','detroid_feedback_reader_qa_20261026'),
   ('20261026215000','detroid_attempt_index_qa_20261026');`);
 // Keep the exact historical statements and versions: the guard verifies their
 // MD5 hashes, not just their names. Never infer an installed migration from a name.
 for(const [version,sql] of originalHistory){
  await db.query('update supabase_migrations.schema_migrations set statements=ARRAY[$1]::text[] where version=$2',[sql,version]);
 }
 await db.exec(baseline);
 // The academic QA schema already exists; the incremental migration must
 // NEVER change it or depend on recreating the academic tables.
 await db.exec(`create table public.learning_practice_submissions(id uuid primary key);
 create table codezero_private.detroid_academic_submissions (
  submission_id uuid primary key references public.learning_practice_submissions(id),
  attempt_id text not null unique references codezero_private.detroid_attempts(id),
  owner_id uuid not null references public.profiles(id),
  source_revision bigint not null check(source_revision between 0 and 9007199254740991),
  source_commands jsonb not null check(jsonb_typeof(source_commands)='array'),
  scenario_id text not null,
  scenario_version integer not null,
  activity_key text not null,
  observation_mapping_version text not null,
  submitted_at timestamptz not null default now()
 );
 alter table codezero_private.detroid_academic_submissions enable row level security;`);
 return db;
}
async function query(db,action,body,expected=null){
 const r=await db.query(
  'select public.detroid_attempt_store($1,$2,$3,$4,$5) as result',
  [actor,action,id,expected,body]);
 return r.rows[0].result;
}
async function withService(db,callback){
 await db.exec('set role service_role');
 try{return await callback();}
 finally{await db.exec('reset role');}
}
async function fingerprint(db){
 return (await db.query(
  "select md5(prosrc) as hash,oid::text as oid,prosecdef,proconfig from pg_proc where oid='public.detroid_attempt_store(uuid,text,text,bigint,jsonb)'::regprocedure"
 )).rows[0];
}

test('QA incremental upgrade preserves real existing attempts, privileges and RPC identity',async()=>{
 const db=await dbFixture();
 try{
  const pre=await fingerprint(db);
  assert.equal(pre.hash,'4f2611ad6bd3459f304ed001f7e0c3e3','fixture must match audited QA body');
  const stored=await withService(db,async()=>{
   assert.equal((await query(db,'insert',initial)).applied,true);
   assert.equal((await query(db,'compare_and_swap',{...initial,revision:1,commands:[command]},0)).applied,true);
   return (await query(db,'read',null)).attempt;
  });
  // Persist an academic record tied to the attempt before upgrading.
  const evidenceId='77777777-7777-4777-8777-777777777777';
  await db.query('insert into public.learning_practice_submissions(id) values($1)',[evidenceId]);
  await db.query(`insert into codezero_private.detroid_academic_submissions
   (submission_id,attempt_id,owner_id,source_revision,source_commands,scenario_id,
    scenario_version,activity_key,observation_mapping_version)
   values ($1,$2,$3,1,$4::jsonb,'account-in-risk',1,'detroid-cs-am-renewal-adoption','v1')`,
   [evidenceId,id,actor,JSON.stringify(stored.commands)]);
  const evidenceBefore=(await db.query('select * from codezero_private.detroid_academic_submissions where submission_id=$1',[evidenceId])).rows[0];
  const academicOid=(await db.query("select 'codezero_private.detroid_academic_submissions'::regclass::oid as oid")).rows[0].oid;
  await db.exec(migration);
  const post=await fingerprint(db);
  assert.equal(post.oid,pre.oid);
  assert.equal(post.hash,'d84a4900c9e0caa68b070a4221a46db1');
  assert.equal(post.prosecdef,false);
  assert.equal((await db.query("select 'codezero_private.detroid_academic_submissions'::regclass::oid as oid")).rows[0].oid,academicOid);
  assert.deepEqual((await db.query('select * from codezero_private.detroid_academic_submissions where submission_id=$1',[evidenceId])).rows[0],evidenceBefore);
  assert.equal((await db.query("select has_function_privilege('anon','public.detroid_attempt_store(uuid,text,text,bigint,jsonb)','EXECUTE') as v")).rows[0].v,false);
  assert.equal((await db.query("select has_function_privilege('authenticated','public.detroid_attempt_store(uuid,text,text,bigint,jsonb)','EXECUTE') as v")).rows[0].v,false);
  assert.equal((await db.query("select has_function_privilege('service_role','public.detroid_attempt_store(uuid,text,text,bigint,jsonb)','EXECUTE') as v")).rows[0].v,true);
  await withService(db,async()=>{
   assert.deepEqual((await query(db,'read',null)).attempt,stored);
   for(const bad of ['',null,'bad/request','with spaces',123]){
    await assert.rejects(
     query(db,'compare_and_swap',{...stored,revision:2,commands:[command,{...command,requestId:bad}]},1),
     /INVALID_REQUEST_ID/
    );
   }
   assert.equal((await query(db,'read',null)).attempt.revision,1);
  });
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_FUNCTION_DRIFT/);
  // Roll back only the function patch, preserving all existing attempt/evidence rows.
  await db.exec(rollback);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
  await withService(db,async()=>assert.deepEqual((await query(db,'read',null)).attempt,stored));
  assert.deepEqual((await db.query('select * from codezero_private.detroid_academic_submissions where submission_id=$1',[evidenceId])).rows[0],evidenceBefore);
  // A subsequent approved reapplication must still be possible.
  await db.exec(migration);
  assert.equal((await fingerprint(db)).hash,'d84a4900c9e0caa68b070a4221a46db1');
 }finally{await db.close();}
});

test('QA incremental upgrade refuses incomplete history and leaves function unchanged',async()=>{
 const db=await dbFixture();
 try{
  await db.exec("delete from supabase_migrations.schema_migrations where name='detroid_attempt_index_qa_20261026'");
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_HISTORY_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
 }finally{await db.close();}
});

test('QA incremental upgrade refuses schema drift and does not create new tables',async()=>{
 const db=await dbFixture();
 try{
  await db.exec('drop table codezero_private.detroid_academic_submissions');
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_SCHEMA_MISSING/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
 }finally{await db.close();}
});

test('QA upgrade rejects unexpected typed columns without changing the old function',async()=>{
 const db=await dbFixture();
 try{
  await db.exec('alter table codezero_private.detroid_attempts add column extraneous text');
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_COLUMN_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
 }finally{await db.close();}
});

test('QA upgrade rejects disabled academic RLS and missing unique ownership key',async()=>{
 const db=await dbFixture();
 try{
  await db.exec('alter table codezero_private.detroid_academic_submissions disable row level security');
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_SECURITY_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
  await db.exec('alter table codezero_private.detroid_academic_submissions enable row level security');
  await db.exec('alter table codezero_private.detroid_academic_submissions drop constraint detroid_academic_submissions_attempt_id_key');
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_SECURITY_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
 }finally{await db.close();}
});

test('QA upgrade rejects elevated client RPC/table grants without changing a function',async()=>{
 const db=await dbFixture();
 try{
  await db.exec("grant execute on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) to authenticated");
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_PRIVILEGE_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
  await db.exec("revoke execute on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) from authenticated");
  await db.exec("grant select on codezero_private.detroid_attempts to anon");
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_PRIVILEGE_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
 }finally{await db.close();}
});

test('manual QA rollback refuses a function that has not been upgraded',async()=>{
 const db=await dbFixture();
 try{
  await assert.rejects(()=>db.exec(rollback),/DETROID_QA_ROLLBACK_VERSION_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
 }finally{await db.close();}
});

test('QA incremental upgrade refuses forged historical statements even when names match',async()=>{
 const db=await dbFixture();
 try{
  await db.exec("update supabase_migrations.schema_migrations set statements=ARRAY['ALTER TABLE fake']::text[] where version='20261026212756'");
  await assert.rejects(()=>db.exec(migration),/DETROID_QA_UPGRADE_HISTORY_FINGERPRINT_DRIFT/);
  assert.equal((await fingerprint(db)).hash,'4f2611ad6bd3459f304ed001f7e0c3e3');
 }finally{await db.close();}
});
