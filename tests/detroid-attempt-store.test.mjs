import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const {supabaseAttemptRepository,personalAttemptAccess,ownerContextAccess}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const sql=await readFile(new URL('../supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql',import.meta.url),'utf8');
const initial={id:'attempt-1',ownerId:owner,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Horizonte',revision:0,commands:[]};
const command={requestId:'r1',node:'request',choice:'promise',reason:'Revisé los compromisos y sus impactos.',confidence:70,assistance:'independent'};
async function fixture(path){
 const db=new PGlite(path);
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table public.profiles(id uuid primary key,status text not null);grant select,update on public.profiles to service_role;create table public.organizations(id uuid primary key,active boolean not null);create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean not null,primary key(organization_id,user_id));grant select,update on public.organizations,public.organization_memberships to service_role;insert into public.organizations values('33333333-3333-4333-8333-333333333333',true);insert into public.organization_memberships values('33333333-3333-4333-8333-333333333333','${owner}',true);insert into public.profiles values('${owner}','active'),('${other}','active');`);
 await db.exec(sql);return db;
}
function client(db){return {async rpc(name,args){
 assert.equal(name,'detroid_attempt_store');
 try{const {rows}=await db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5) as result',[args.p_actor,args.p_action,args.p_id,args.p_expected,args.p_attempt]);return {data:rows[0].result,error:null};}
 catch(error){return {data:null,error:{code:error.code}};}
}};}
async function store(db,actor,action,attempt=initial,expected=null){
 return (await db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5) as result',[actor,action,attempt.id,expected,attempt])).rows[0].result;
}

test('file-backed PostgreSQL survives close and reopen, with replay from a fresh service',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'detroid-store-'));let db;
 try{
  db=await fixture(folder);await db.exec('set role service_role');
  const deps={repository:supabaseAttemptRepository(client(db),owner),access:personalAttemptAccess,scenario:async(id,v)=>id===FIRST_CHAPTER.id&&v===1?FIRST_CHAPTER:null};
  const service=attemptService(deps),actor={id:owner,active:true};
  await service.start(actor,initial);await service.submit(actor,initial.id,0,command);
  await db.close();db=new PGlite(folder);await db.exec('set role service_role');
  const resumed=attemptService({...deps,repository:supabaseAttemptRepository(client(db),owner)});
  const view=await resumed.resume(actor,initial.id);
  assert.equal(view.node,'commitment');assert.equal(view.revision,1);assert.equal(view.metrics.trust,60);
  assert.equal((await resumed.submit(actor,initial.id,0,command)).revision,1);
  assert.equal((await resumed.history(actor,initial.id)).events.length,1);
 }finally{if(db&&!db.closed)await db.close();await rm(folder,{recursive:true,force:true});}
});

test('atomic insert and revision updates reject duplicates and stale competing writes',async()=>{
 const db=await fixture();try{
  await db.exec('set role service_role');
  assert.equal((await store(db,owner,'insert')).applied,true);
  assert.equal((await store(db,owner,'insert')).applied,false);
  const first={...initial,revision:1,commands:[command]};
  const competing={...first,commands:[{...command,requestId:'r2',choice:'investigate'}]};
  const result=await Promise.all([store(db,owner,'compare_and_swap',first,0),store(db,owner,'compare_and_swap',competing,0)]);
  assert.equal(result.filter(row=>row.applied).length,1);
  assert.equal((await store(db,owner,'read')).attempt.commands.length,1);
 }finally{await db.close();}
});

test('database forbids history rewrite, scenario changes and repeated request IDs',async()=>{
 const db=await fixture();try{
  await db.exec('set role service_role');await store(db,owner,'insert');
  const first={...initial,revision:1,commands:[command]};await store(db,owner,'compare_and_swap',first,0);
  await assert.rejects(store(db,owner,'compare_and_swap',{...initial,revision:2},1),/HISTORY_CONFLICT/);
  await assert.rejects(store(db,owner,'compare_and_swap',{...first,revision:2,scenarioVersion:2},1),/IMMUTABLE_ATTEMPT/);
  await assert.rejects(store(db,owner,'compare_and_swap',{...first,revision:2,commands:[command,command]},1),/IDEMPOTENCY_CONFLICT/);
  const renamed=await store(db,owner,'compare_and_swap',{...first,revision:2,company:'Compañía Nueva'},1);
  assert.equal(renamed.attempt.commands.length,1);assert.equal(renamed.attempt.company,'Compañía Nueva');
 }finally{await db.close();}
});

test('RPC and private table deny client roles; service operations enforce actor ownership and live status',async()=>{
 const db=await fixture();try{
  for(const role of ['anon','authenticated']){
   await db.exec(`set role ${role}`);
   await assert.rejects(store(db,owner,'insert'),error=>error.code==='42501');
   await assert.rejects(db.query('select * from codezero_private.detroid_attempts'),error=>error.code==='42501');
   await db.exec('reset role');
  }
  await db.exec('set role service_role');await store(db,owner,'insert');
  assert.equal((await store(db,other,'read')).attempt,null);
  assert.equal((await store(db,other,'compare_and_swap',{...initial,ownerId:other,revision:1,company:'Ajena'},0)).applied,false);
  // Company context: never a malformed id, never without live active membership; membership loss closes it.
  const org='33333333-3333-4333-8333-333333333333';
  await assert.rejects(store(db,owner,'insert',{...initial,id:'corporate-bad',organizationId:'not-a-uuid'}),/INVALID_ATTEMPT/);
  await assert.rejects(store(db,other,'insert',{...initial,id:'corporate-x',ownerId:other,organizationId:org}),/FORBIDDEN/);
  assert.equal((await store(db,owner,'insert',{...initial,id:'corporate',organizationId:org})).attempt.organizationId,org);
  await assert.rejects(store(db,owner,'compare_and_swap',{...initial,id:'corporate',organizationId:null,revision:1,company:'Movida'},0),/IMMUTABLE_ATTEMPT/);
  await db.exec('reset role');await db.query('update public.organization_memberships set active=false');await db.exec('set role service_role');
  await assert.rejects(store(db,owner,'read',{...initial,id:'corporate'}),/FORBIDDEN/);
  assert.equal((await store(db,owner,'read')).attempt.organizationId,null);
  await db.exec('reset role');await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);
  await db.exec('set role service_role');await assert.rejects(store(db,owner,'read'),/FORBIDDEN/);
  await assert.rejects(store(db,owner,'compare_and_swap',{...initial,revision:1,company:'Otra'},0),/FORBIDDEN/);
 }finally{await db.close();}
});

test('adapter never trusts corporate context, a different actor or malformed RPC replies',async()=>{
 let calls=0;const repository=supabaseAttemptRepository({async rpc(){calls++;return {data:{applied:true,attempt:{...initial,ownerId:other}},error:null};}},owner);
 await assert.rejects(repository.insert({...initial,ownerId:other}),/CONTEXT_UNSUPPORTED/);
 await assert.rejects(repository.insert({...initial,organizationId:'not-a-uuid'}),/CONTEXT_UNSUPPORTED/);assert.equal(calls,0);
 await assert.rejects(repository.read(initial.id),/INVALID_STORE_RESPONSE/);
 assert.deepEqual(await personalAttemptAccess({id:owner,active:true},{...initial,organizationId:other}),{read:false,decide:false,configure:false});
 // Company access only for the owner and only for organizations in the live membership set.
 const access=ownerContextAccess(new Set(['33333333-3333-4333-8333-333333333333']));
 assert.deepEqual(await access({id:owner,active:true},{...initial,organizationId:'33333333-3333-4333-8333-333333333333'}),{read:true,decide:true,configure:true});
 assert.deepEqual(await access({id:owner,active:true},{...initial,organizationId:other}),{read:false,decide:false,configure:false});
 assert.deepEqual(await access({id:other,active:true},{...initial,organizationId:'33333333-3333-4333-8333-333333333333'}),{read:false,decide:false,configure:false});
});

test('HTTP handlers run the real service and SQL store: save, retry, resume, conflict, review and revoke',async()=>{
 const db=await fixture();try{
  await db.exec('set role service_role');let enabled=true,signed=true,rate=true,actorId=owner;
  const routes=loadTs('app/api/detroid/route.ts',{
   '../../../lib/detroid/server':{detroidEnabled:()=>enabled,personalDetroidSession:async()=>signed?{
    actor:{id:actorId,active:true},service:attemptService({repository:supabaseAttemptRepository(client(db),actorId),access:personalAttemptAccess,scenario:async()=>FIRST_CHAPTER,allowExploration:async()=>true}),
   }:null},
   '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:rate})},
  });
  const post=(body,origin='https://qa.example.test')=>routes.POST(new Request('https://qa.example.test/api/detroid',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
  const get=(view='resume')=>routes.GET(new Request('https://qa.example.test/api/detroid?id=attempt-1&view='+view));
  enabled=false;assert.equal((await get()).status,404);enabled=true;
  signed=false;assert.equal((await get()).status,401);signed=true;
  assert.equal((await post({action:'start',id:initial.id,company:'Horizonte'},'https://other.example.test')).status,403);
  assert.equal((await post({action:'start',id:initial.id,company:'Horizonte',ownerId:other})).status,400);
  assert.equal((await post({action:'start',id:initial.id,company:'Horizonte'})).status,201);
  assert.equal((await post({action:'submit',id:initial.id,revision:0,command})).status,200);
  assert.equal((await post({action:'submit',id:initial.id,revision:0,command})).status,200);
  assert.equal((await get()).headers.get('cache-control'),'private, no-store');
  assert.equal((await (await get()).json()).revision,1);
  assert.equal((await post({action:'rename',id:initial.id,revision:0,company:'Otra'})).status,409);
  const wire=JSON.stringify(await (await get('journey')).json());assert.ok(!wire.includes('later'));assert.ok(!wire.includes('findings'));
  assert.equal((await get('debrief')).status,409);
  assert.equal((await post({action:'explore',id:initial.id,forkSequence:1,commands:[]})).status,409);
  for(const [revision,node,choice] of [[1,'commitment','check'],[2,'review','recover']])assert.equal((await post({action:'submit',id:initial.id,revision,command:{...command,requestId:'r'+(revision+1),node,choice}})).status,200);
  assert.equal((await (await get('debrief')).json()).observedEffects[0].causeSequence,1);
  const branch=await post({action:'explore',id:initial.id,forkSequence:1,commands:[]});assert.equal(branch.status,200);assert.equal((await branch.json()).grantsIndependentEvidence,false);
  const before=await store(db,owner,'read');
  const localized=await routes.POST(new Request('https://qa.example.test/api/detroid?locale=fr',{method:'POST',headers:{origin:'https://qa.example.test','content-type':'application/json'},body:JSON.stringify({action:'explore',id:initial.id,forkSequence:1,commands:[]})}));
  assert.equal(localized.status,200);const localizedBranch=await localized.json();
  assert.match(localizedBranch.journey.nodes[0].title,/Le client demande/);assert.equal(localizedBranch.journey.nodes.length,1);assert.equal(localizedBranch.comparison,null);
  assert.deepEqual(await store(db,owner,'read'),before);
  const invalidLocale=await routes.POST(new Request('https://qa.example.test/api/detroid?locale=zz',{method:'POST',headers:{origin:'https://qa.example.test','content-type':'application/json'},body:JSON.stringify({action:'explore',id:initial.id,forkSequence:1,commands:[]})}));
  assert.equal(invalidLocale.status,400);
  assert.equal((await (await get()).json()).revision,3);
  actorId=other;assert.equal((await get()).status,404);actorId=owner;
  rate=false;assert.equal((await post({action:'rename',id:initial.id,revision:3,company:'Otra'})).status,429);rate=true;
  await db.exec('reset role');await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);await db.exec('set role service_role');
  assert.equal((await get()).status,403);
 }finally{await db.close();}
});
