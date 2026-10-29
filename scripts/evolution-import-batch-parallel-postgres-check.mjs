#!/usr/bin/env node
/**
 * REAL two-backend PostgreSQL concurrency check for Evolution F4.
 * Usage (LOCAL THROWAWAY DB ONLY):
 *   EVOLUTION_IMPORT_DISPOSABLE_DB_URL=postgresql://postgres@127.0.0.1:5432/evolution_import_disposable_test \
 *     node scripts/evolution-import-batch-parallel-postgres-check.mjs
 *
 * Requires installed psql, an EMPTY disposable database owned by a local
 * superuser, and the SQL staging file. Never accepts remote or production URLs.
 * Does NOT run against Supabase or change databases outside its supplied,
 * deliberately named, localhost-only disposable database.
 */
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const raw=process.env.EVOLUTION_IMPORT_DISPOSABLE_DB_URL;
let url;
try{url=new URL(raw??'');}catch{throw Error('DISPOSABLE_DB_URL_REQUIRED');}
if(!['postgres:','postgresql:'].includes(url.protocol)||
   !['localhost','127.0.0.1','[::1]'].includes(url.hostname)||
   !/^\/evolution_import_disposable_[a-z0-9_]{1,40}$/.test(url.pathname)||
   url.search||url.hash||url.username==='service_role')
  throw Error('LOCAL_THROWAWAY_DATABASE_REQUIRED');
const conn=raw;
const env={...process.env,PGCONNECT_TIMEOUT:'5'};
const args=['-X','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate','-d',conn];
const holderTimeoutMs=12000;
function run(sql,label){
  return new Promise((done,fail)=>{
    const cp=spawn('psql',[...args,'-c',sql],{env,stdio:['ignore','pipe','pipe']});
    let out='',err='';
    cp.stdout.on('data',b=>out+=String(b));
    cp.stderr.on('data',b=>err+=String(b));
    cp.on('error',fail);
    cp.on('close',code=>done({label,code,out,err}));
  });
}
function ok(r,label){
  assert.equal(r.code,0,label+': '+r.err);
  return r.out;
}
function jsonReceipt(r,label){
  // psql -c with SET ROLE + SET claim + SELECT may emit command tags
  // (SET) before the JSON value. Parse the JSON line, not entire stdout.
  const lines=ok(r,label).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const line=lines.findLast(x=>x.startsWith('{')&&x.includes('"status"'));
  assert.ok(line,label+': receipt JSON missing from psql output');
  return JSON.parse(line);
}
async function denied(sql,sqlstate,label){
  const r=await run(sql,label);
  assert.notEqual(r.code,0,label+' unexpectedly succeeded');
  assert.match(r.err,new RegExp(sqlstate),label+': '+r.err);
}
function role(uid,sql){
  assert.match(uid,/^[0-9a-f-]{36}$/);
  return "set role authenticated; set request.jwt.claim.sub='"+uid+"'; "+sql;
}
const OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADMIN='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const STAFF='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORG='11111111-1111-4111-8111-111111111111';
const ORG_B='22222222-2222-4222-8222-222222222222';
const BATCH='33333333-3333-4333-8333-333333333333';
const REQUEST_A='44444444-4444-4444-8444-444444444444';
const REQUEST_B='55555555-5555-4555-8555-555555555555';
const HASH='a'.repeat(64);
const migration=resolve(fileURLToPath(new URL('../docs/garciloga-evolution/sql/import_batch_staging.sql',import.meta.url)));

const c=spawnSync('psql',['--version'],{env,encoding:'utf8'});
if(c.error||c.status!==0)throw Error('PSQL_NOT_INSTALLED');
const empty=await run("select count(*) from pg_catalog.pg_class where relname in ('evolution_import_batches','evolution_import_audit')",'preflight');
assert.equal(ok(empty,'preflight').trim(),'0');
const fixture=[
 'create role anon nologin;',
 'create role authenticated nologin;',
 'create role service_role nologin;',
 'create schema auth;',
 "create function auth.uid() returns uuid language sql stable set search_path='' as $$ select nullif(pg_catalog.current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
 'grant usage on schema auth to authenticated;',
 'grant execute on function auth.uid() to authenticated;',
 'create table public.profiles(id uuid primary key,status text not null);',
 'create table public.organizations(id uuid primary key,active boolean not null);',
 'create table public.organization_memberships(organization_id uuid not null references public.organizations(id),user_id uuid not null references public.profiles(id),role text not null,active boolean not null,primary key(organization_id,user_id));',
 ...[OWNER,ADMIN,STAFF].map(id=>"insert into public.profiles values('"+id+"','active');"),
 ...[ORG,ORG_B].map(id=>"insert into public.organizations values('"+id+"',true);"),
 "insert into public.organization_memberships values('"+ORG+"','"+OWNER+"','owner',true);",
 "insert into public.organization_memberships values('"+ORG+"','"+ADMIN+"','admin',true);",
 "insert into public.organization_memberships values('"+ORG+"','"+STAFF+"','manager',true);",
].join('\n');
ok(await run(fixture,'fixture'),'fixture');
const applied=spawnSync('psql',[...args,'-f',migration],{env,encoding:'utf8',timeout:12000});
assert.equal(applied.status,0,'SQL staging failed: '+applied.stderr);
const expires=new Date(Date.now()+3600000).toISOString();
const prepare="select public.evolution_import_batch_prepare('"+ORG+"','"+BATCH+"','"+HASH+"',3,'"+expires+"');";
const originalPrepareReceipt=jsonReceipt(await run(role(OWNER,prepare),'prepare'),'prepare');
assert.equal(originalPrepareReceipt.status,'prepared');
assert.equal(originalPrepareReceipt.revision,1);
const shiftedExpiry=new Date(Date.now()+7200000).toISOString();
const changedExpiryPrepare="select public.evolution_import_batch_prepare('"+ORG+"','"+BATCH+"','"+HASH+"',3,'"+shiftedExpiry+"');";
const replayReceipt=jsonReceipt(await run(role(OWNER,changedExpiryPrepare),'prepare replay different TTL'),'prepare replay different TTL');
// Stable same-identity replays do NOT modify the stored expiry or create
// another prepare event, even if the server's current clock has advanced.
assert.equal(replayReceipt.expiresAt,originalPrepareReceipt.expiresAt);
assert.equal(replayReceipt.revision,1);
const prepAudit=ok(await run("select action||':'||revision from codezero_private.evolution_import_audit where batch_id='"+BATCH+"' order by revision",'prepare replay audit'),'prepare replay audit');
assert.equal(prepAudit.trim(),'prepare:1','retry may not append prepare audit');

const decide=(who,id)=>role(who,"select public.evolution_import_batch_decide('"+ORG+"','"+BATCH+"','"+id+"','approve',1,'"+HASH+"');");
// Ensure the two decisions truly contend on the SAME locked row, rather than
// relying on clock coincidence. A third independent PostgreSQL connection
// holds the batch lock until both calls are started.
const holder=spawn('psql',args,{env,stdio:['pipe','pipe','pipe']});
const holderFinished=new Promise((resolve,reject)=>{
  holder.once('close',code=>code===0?resolve():reject(Error('LOCK_HOLDER_FAILED '+code)));
  holder.once('error',reject);
});
let logs='',errors='';
holder.stdout.on('data',b=>logs+=String(b));
holder.stderr.on('data',b=>errors+=String(b));
const signal=new Promise((yes,no)=>{
  const guard=setTimeout(()=>no(Error('LOCK_HOLDER_TIMEOUT '+errors)),holderTimeoutMs);
  holder.stdout.on('data',()=>{
    if(logs.includes('LOCK_HELD')){clearTimeout(guard);yes();}
  });
  holder.on('error',e=>{clearTimeout(guard);no(e)});
  holder.on('exit',code=>{if(!logs.includes('LOCK_HELD')){clearTimeout(guard);no(Error('LOCK_HOLDER_EXIT '+code+' '+errors))}});
});
holder.stdin.write("begin; select batch_id from codezero_private.evolution_import_batches where organization_id='"+ORG+"' and batch_id='"+BATCH+"' for update; select 'LOCK_HELD';\n");
await signal;
const left=run(decide(OWNER,REQUEST_A),'owner-approval');
const right=run(decide(ADMIN,REQUEST_B),'admin-approval');
// Both processes have an independent PostgreSQL backend; release the row
// after they have attempted to queue. A lock wait avoids forced deadlock.
await new Promise(r=>setTimeout(r,400));
holder.stdin.end('commit;\n');
const [a,b]=await Promise.all([left,right]);
await holderFinished;
const successes=[a,b].filter(x=>x.code===0),conflicts=[a,b].filter(x=>x.code!==0);
assert.equal(successes.length,1,JSON.stringify({a,b}));
assert.equal(conflicts.length,1,JSON.stringify({a,b}));
assert.match(conflicts[0].err,/40001/,conflicts[0].err);
const state=ok(await run("select status||':'||revision from codezero_private.evolution_import_batches where batch_id='"+BATCH+"'",'status'),'status');
assert.match(state,/approved:2/);
const audit=ok(await run("select action||':'||revision from codezero_private.evolution_import_audit where batch_id='"+BATCH+"' order by revision",'audit'),'audit');
assert.match(audit,/prepare:1/);
assert.match(audit,/approve:2/);
assert.equal(audit.trim().split('\n').length,2,'no duplicate approval audit');
// --- Durable idempotency gate (REAL PostgreSQL, not a mocked contract) ---
// Replaying EXACTLY the winning request must return the persisted receipt, not
// create a new audit row or advance the revision.
const winner=a.code===0?{actor:OWNER,action:REQUEST_A}:{actor:ADMIN,action:REQUEST_B};
const other=winner.actor===OWNER?ADMIN:OWNER;
const retry=ok(await run(decide(winner.actor,winner.action),'idempotent retry'),'idempotent retry');
assert.match(retry,/"status": "approved"/,'exact retry must stay approved');
assert.match(retry,/"revision": 2/,'exact retry must return revision 2');
const conflictingDecision=(actor,action,kind,revision,fingerprint)=>role(actor,
  "select public.evolution_import_batch_decide('"+ORG+"','"+BATCH+"','"+action+"','"+kind+"',"+revision+",'"+fingerprint+"');");
await denied(conflictingDecision(winner.actor,winner.action,'reject',1,HASH),'23505','action id reused for reject');
await denied(conflictingDecision(other,winner.action,'approve',1,HASH),'23505','action id stolen by another admin');
await denied(conflictingDecision(winner.actor,winner.action,'approve',2,HASH),'23505','action id with changed revision');
await denied(conflictingDecision(winner.actor,winner.action,'approve',1,'b'.repeat(64)),'23505','action id with changed fingerprint');
const afterRetry=ok(await run(
  "select status||':'||revision from codezero_private.evolution_import_batches where batch_id='"+BATCH+"'",
  'retry state'),'retry state');
assert.match(afterRetry,/approved:2/);
const afterRetryAudit=ok(await run(
  "select action||':'||revision from codezero_private.evolution_import_audit where batch_id='"+BATCH+"' order by revision",
  'retry audit'),'retry audit');
assert.equal(afterRetryAudit.trim().split('\n').length,2,'a replay must not append audit events');

// A second isolated batch checks TWO simultaneous, byte-identical approval
// requests. Unlike the first race (different action IDs -> 1 CAS conflict),
// these must BOTH succeed but create exactly ONE approval audit event.
const identicalBatch='66666666-6666-4666-8666-666666666666';
const identicalAction='77777777-7777-4777-8777-777777777777';
const identicalPrepare="select public.evolution_import_batch_prepare('"+ORG+"','"+identicalBatch+"','"+HASH+"',3,'"+expires+"');";
ok(await run(role(OWNER,identicalPrepare),'prepare identical batch'),'prepare identical batch');
ok(await run(role(OWNER,identicalPrepare),'replay prepare'),'replay prepare');
await denied(role(OWNER,"select public.evolution_import_batch_prepare('"+ORG+"','"+identicalBatch+"','"+('b'.repeat(64))+"',3,'"+expires+"');"),'23505','same batch id with changed fingerprint');
await denied(role(ADMIN,identicalPrepare),'23505','batch id stolen by another admin');
const identicalSql=role(OWNER,
  "select public.evolution_import_batch_decide('"+ORG+"','"+identicalBatch+"','"+identicalAction+"','approve',1,'"+HASH+"');");
const [same1,same2]=await Promise.all([
  run(identicalSql,'same action concurrent A'),
  run(identicalSql,'same action concurrent B'),
]);
ok(same1,'same action concurrent A');
ok(same2,'same action concurrent B');
for(const receipt of [same1.out,same2.out]){
  assert.match(receipt,/"status": "approved"/,'both identical requests must succeed');
  assert.match(receipt,/"revision": 2/,'identical retries must return same revision');
}
const identicalState=ok(await run(
  "select status||':'||revision from codezero_private.evolution_import_batches where batch_id='"+identicalBatch+"'",
  'same action state'),'same action state');
assert.match(identicalState,/approved:2/);
const identicalAudit=ok(await run(
  "select action||':'||revision from codezero_private.evolution_import_audit where batch_id='"+identicalBatch+"' order by revision",
  'same action audit'),'same action audit');
assert.equal(identicalAudit.trim().split('\n').length,2,'two identical concurrent calls must append ONE approval');
assert.match(identicalAudit,/prepare:1/);
assert.match(identicalAudit,/approve:2/);

await denied(role(STAFF,"select public.evolution_import_batch_read('"+ORG+"','"+BATCH+"');"),'42501','staff cannot read');
await denied(role(OWNER,"select public.evolution_import_batch_read('"+ORG_B+"','"+BATCH+"');"),'42501','cross-tenant cannot read');
await denied(role(OWNER,"update codezero_private.evolution_import_batches set status='rejected'"),'42501','no direct DML');
console.log('REAL_POSTGRES_IMPORT_IDEMPOTENCY: PASS (exact retries unchanged, mismatched action IDs 23505, concurrent identical approvals 1 event)');
console.log('REAL_POSTGRES_TWO_CONNECTION_CAS: PASS (1 approved, 1 SQLSTATE 40001, 2 audited events)');
console.log('Disposable local DB remains for manual inspection; never run against remote or production.');
