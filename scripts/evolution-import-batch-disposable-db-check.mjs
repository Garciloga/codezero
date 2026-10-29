#!/usr/bin/env node
/**
 * Disposable PGlite/Postgres engine: no remote DB, Supabase or cost.
 * Requires the repository's existing @electric-sql/pglite devDependency.
 * PGlite single-engine CAS checks are NOT a two-connection race test.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADMIN='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MEMBER='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OTHER='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ORG='11111111-1111-4111-8111-111111111111';
const ORG2='22222222-2222-4222-8222-222222222222';
const BATCH='33333333-3333-4333-8333-333333333333';
const ACTION='44444444-4444-4444-8444-444444444444';
const VOID='55555555-5555-4555-8555-555555555555';
const FP='a'.repeat(64);
const SOURCE=new URL('../docs/garciloga-evolution/sql/import_batch_staging.sql',import.meta.url);
let assertions=0;
function pass(){assertions++;}
async function as(user,sql,params=[]){
  await db.exec('reset role');
  await db.query("select pg_catalog.set_config('request.jwt.claim.sub',$1,false)",[user??'']);
  await db.exec('set role authenticated');
  try{return await db.query(sql,params);}
  finally{await db.exec('reset role');}
}
async function denied(promise,code){
  try{await promise;assert.fail('Expected SQLSTATE '+code);}
  catch(e){
    assert.ok(e.code,'SQLSTATE code required: '+e.message);
    assert.equal(e.code,code,e.message);
  }
  pass();
}
try{
  await db.exec([
    'create role anon nologin;',
    'create role authenticated nologin;',
    'create role service_role nologin;',
    'create schema auth;',
    "create function auth.uid() returns uuid language sql stable set search_path='' as $$ select nullif(pg_catalog.current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
    'grant usage on schema auth to authenticated;',
    'grant execute on function auth.uid() to authenticated;',
    'create table public.profiles(id uuid primary key,status text not null);',
    'create table public.organizations(id uuid primary key,active boolean not null);',
    'create table public.organization_memberships(organization_id uuid not null references public.organizations(id),user_id uuid not null references public.profiles(id),role text not null,active boolean not null,primary key(organization_id,user_id));'
  ].join('\n'));
  for(const id of [OWNER,ADMIN,MEMBER,OTHER])await db.query(
    'insert into public.profiles(id,status) values($1,$2)',[id,'active']);
  for(const org of [ORG,ORG2])await db.query(
    'insert into public.organizations(id,active) values($1,true)',[org]);
  for(const [org,id,role] of [[ORG,OWNER,'owner'],[ORG,ADMIN,'admin'],
     [ORG,MEMBER,'manager'],[ORG2,OTHER,'owner']])
    await db.query('insert into public.organization_memberships values($1,$2,$3,true)',[org,id,role]);
  await db.exec(readFileSync(SOURCE,'utf8'));
  pass();
  const expiry=new Date(Date.now()+3600000).toISOString();
  const create='select public.evolution_import_batch_prepare($1,$2,$3,$4,$5) as receipt';
  const decide='select public.evolution_import_batch_decide($1,$2,$3,$4,$5,$6) as receipt';
  const read='select public.evolution_import_batch_read($1,$2) as receipt';
  let result=(await as(OWNER,create,[ORG,BATCH,FP,3,expiry])).rows[0].receipt;
  assert.equal(result.status,'prepared');assert.equal(result.revision,1);pass();
  result=(await as(OWNER,create,[ORG,BATCH,FP,3,expiry])).rows[0].receipt;
  assert.equal(result.revision,1);pass();
  await denied(as(OWNER,create,[ORG,BATCH,'b'.repeat(64),3,expiry]),'23505');
  await denied(as(MEMBER,read,[ORG,BATCH]),'42501');
  await denied(as(OTHER,read,[ORG,BATCH]),'42501');
  await denied(as(null,read,[ORG,BATCH]),'42501');
  await denied(as(OTHER,create,[ORG,BATCH,FP,3,expiry]),'42501');
  await denied(as(OWNER,'select * from codezero_private.evolution_import_batches'),'42501');
  result=(await as(ADMIN,decide,[ORG,BATCH,ACTION,'approve',1,FP])).rows[0].receipt;
  assert.equal(result.status,'approved');assert.equal(result.revision,2);pass();
  result=(await as(ADMIN,decide,[ORG,BATCH,ACTION,'approve',1,FP])).rows[0].receipt;
  assert.equal(result.revision,2);pass();
  await denied(as(ADMIN,decide,[ORG,BATCH,ACTION,'reject',1,FP]),'23505');
  await denied(as(OWNER,decide,[ORG,BATCH,'66666666-6666-4666-8666-666666666666','approve',1,FP]),'40001');
  await denied(as(OWNER,decide,[ORG,BATCH,'77777777-7777-4777-8777-777777777777','void',1,FP]),'40001');
  result=(await as(OWNER,decide,[ORG,BATCH,VOID,'void',2,FP])).rows[0].receipt;
  assert.equal(result.status,'voided');assert.equal(result.revision,3);pass();
  const logs=await db.query('select action from codezero_private.evolution_import_audit order by revision');
  assert.deepEqual(logs.rows.map(r=>r.action),['prepare','approve','void']);pass();
  await denied(db.query('delete from codezero_private.evolution_import_audit where batch_id=$1',[BATCH]),'42501');
  await db.query('update public.organization_memberships set active=false where organization_id=$1 and user_id=$2',[ORG,ADMIN]);
  await denied(as(ADMIN,read,[ORG,BATCH]),'42501');
  const tables=await db.query("select count(*)::integer as n from information_schema.tables where table_schema='codezero_private' and table_name like 'evolution_import_%'");
  assert.equal(tables.rows[0].n,2);pass();
  await denied(as(OWNER,"update codezero_private.evolution_import_batches set status='approved'"),'42501');
  console.log('EVOLUTION_IMPORT_DISPOSABLE_DB: PASS '+assertions+' assertions');
  console.log('Sequential CAS verified. Simultaneous two-backend contention NOT TESTED.');
}catch(error){
  console.error('EVOLUTION_IMPORT_DISPOSABLE_DB: FAIL',error);
  process.exitCode=1;
}finally{await db.close();}
