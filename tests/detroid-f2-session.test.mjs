import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {loadTs} from './helpers/load-typescript.mjs';
const {detroidSessionIdentity,sessionBoundDetroidClient}=loadTs('lib/detroid/session-client.ts');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const first='33333333-3333-4333-8333-333333333333',second='44444444-4444-4444-8444-444444444444';
test('verified claims bind subject, concrete session, role and expiry',()=>{
 const claims={sub:owner,session_id:first,role:'authenticated',exp:Date.now()/1000+60};
 assert.deepEqual(detroidSessionIdentity(owner,claims),{actorId:owner,sessionId:first});
 for(const change of [{sub:other},{session_id:null},{role:'service_role'},{exp:0},{exp:'9999999999'}])assert.throws(()=>detroidSessionIdentity(owner,{...claims,...change}),/FORBIDDEN/);
});
test('all adapter operations are session-bound and cannot override actor or RPC',async()=>{
 const calls=[],client=sessionBoundDetroidClient({rpc:async(...args)=>{calls.push(args);return {data:null,error:null};}},{actorId:owner,sessionId:first});
 await client.rpc('list_detroid_attempts',{p_actor:owner});
 assert.deepEqual(calls,[['detroid_session_dispatch',{p_actor:owner,p_session:first,p_operation:'list_detroid_attempts',p_args:{p_actor:owner}}]]);
 assert.throws(()=>client.rpc('list_detroid_attempts',{p_actor:other}),/FORBIDDEN/);
 assert.throws(()=>client.rpc('arbitrary_function',{p_actor:owner}),/FORBIDDEN/);
});
// SQL behavior only: Auth tables are fixtures. This does NOT certify Supabase
// Auth/JWT/RLS or independent connections/concurrent revocation.
test('SQL dispatcher denies revoked session while a second session remains valid; checks ownership and ACL',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create schema codezero_private;
   create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   create table public.profiles(id uuid primary key,status text);
   insert into auth.users(id) values('${owner}'),('${other}');
   insert into auth.sessions values('${first}','${owner}',null),('${second}','${owner}',null);
   insert into public.profiles values('${owner}','active'),('${other}','active');
   grant select,update on public.profiles to service_role;
  `);
  for(const name of ['detroid_attempt_store','detroid_session_dispatch'])await db.exec(await readFile(new URL(`../supabase/local_qa_drafts/${name}.DRAFT.sql`,import.meta.url),'utf8'));
  const call=async(session,actor=owner,op='list_detroid_attempts',args={p_actor:actor})=>(await db.query('select public.detroid_session_dispatch($1,$2,$3,$4) result',[actor,session,op,args])).rows[0].result;
  await db.exec('set role service_role');
  assert.deepEqual(await call(first),{attempts:[],nextCursor:null});
  await assert.rejects(call(first,other),/FORBIDDEN/);
  await assert.rejects(call(first,owner,'list_detroid_attempts',{p_actor:other}),/FORBIDDEN/);
  await assert.rejects(call(first,owner,'unsafe'),/FORBIDDEN/);
  await db.exec(`reset role;delete from auth.sessions where id='${first}';set role service_role`);
  await assert.rejects(call(first),/FORBIDDEN/);
  assert.deepEqual(await call(second),{attempts:[],nextCursor:null});
  await db.exec(`reset role;update auth.sessions set not_after=now()-interval '1 second' where id='${second}';set role service_role`);
  await assert.rejects(call(second),/FORBIDDEN/);
  await db.exec(`reset role;update auth.sessions set not_after=null;update auth.users set banned_until=now()+interval '1 hour' where id='${owner}';set role service_role`);
  await assert.rejects(call(second),/FORBIDDEN/);
  await db.exec(`reset role;update auth.users set banned_until=null;update public.profiles set status='inactive' where id='${owner}';set role service_role`);
  await assert.rejects(call(second),/FORBIDDEN/);
  await db.exec('reset role;set role authenticated');
  await assert.rejects(call(second),/permission denied/);
  await assert.rejects(db.query('select codezero_private.require_detroid_session($1,$2)',[owner,second]),/permission denied/);
 }finally{await db.close();}
});
