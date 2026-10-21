import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const compiled=ts.transpileModule(read('lib/billing/webhook-claim.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports','require',compiled)(mod,mod.exports,createRequire(import.meta.url));
const {claimWebhookEvent,finishWebhookEvent,claimResponse}=mod.exports;

// Real PostgreSQL in memory: base table from earlier migrations, then the claim RPCs.
async function database(){
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;`);
  for(const f of ['004_stripe_webhook_events.sql','009_harden_stripe_webhook_events.sql','20261021130000_stripe_webhook_claim_rpc.sql'])
    await db.exec(read('supabase/migrations/'+f));
  return db;
}
// Minimal PostgREST-like adapter so the TypeScript module runs against PGlite.
function adapter(db){
  return {
    async rpc(fn,args){
      try{
        const keys=Object.keys(args);
        const r=await db.query(`select public.${fn}(${keys.map((k,i)=>k+' => $'+(i+1)).join(',')}) as v`,keys.map(k=>args[k]));
        return {data:r.rows[0].v,error:null};
      }catch(e){return {data:null,error:{code:e.code,message:e.message}};}
    },
    from(){throw new Error('legacy path not expected');}
  };
}

test('claim RPC: first claim wins, concurrent delivery is busy, processed is acknowledged',async()=>{
  const db=await database(),api=adapter(db);
  const first=await claimWebhookEvent(api,'evt_test_0001','invoice.paid');
  assert.equal(first.outcome,'claimed');assert.equal(first.legacy,false);
  const second=await claimWebhookEvent(api,'evt_test_0001','invoice.paid');
  assert.equal(second.outcome,'busy');
  assert.equal(claimResponse('busy').status,503,'a busy event must be retried by Stripe, not acknowledged');
  // A stale worker cannot finish with a foreign token.
  assert.equal(await finishWebhookEvent(api,'evt_test_0001',{outcome:'claimed',claim:crypto.randomUUID(),legacy:false},true),false);
  assert.equal(await finishWebhookEvent(api,'evt_test_0001',first,true),true);
  const replay=await claimWebhookEvent(api,'evt_test_0001','invoice.paid');
  assert.equal(replay.outcome,'processed');
  assert.equal(claimResponse('processed').status,200);
});

test('claim RPC: failed events are reclaimable, type mismatch is never reclaimed',async()=>{
  const db=await database(),api=adapter(db);
  const first=await claimWebhookEvent(api,'evt_test_0002','invoice.paid');
  assert.equal(await finishWebhookEvent(api,'evt_test_0002',first,false,'boom'),true);
  assert.equal((await db.query(`select status,last_error from public.stripe_webhook_events where event_id='evt_test_0002'`)).rows[0].status,'failed');
  assert.equal((await claimWebhookEvent(api,'evt_test_0002','customer.subscription.updated')).outcome,'busy');
  assert.equal((await claimWebhookEvent(api,'evt_test_0002','invoice.paid')).outcome,'claimed');
  assert.equal((await db.query(`select attempts from public.stripe_webhook_events where event_id='evt_test_0002'`)).rows[0].attempts,2);
});

test('claim RPC: malformed identifiers fail closed and only service_role may execute',async()=>{
  const db=await database(),api=adapter(db);
  assert.equal((await claimWebhookEvent(api,'not-an-event','invoice.paid')).outcome,'error');
  assert.equal(claimResponse('error').status,500);
  for(const role of ['anon','authenticated']){
    await db.exec('begin; set local role '+role+';');
    await assert.rejects(()=>db.query(`select public.stripe_claim_webhook_event('evt_test_0003','invoice.paid',gen_random_uuid())`));
    await db.exec('rollback');
  }
});

test('missing RPC (database not migrated yet) falls back to the previous table claim',async()=>{
  const writes=[];
  let row=null;
  const table={
    select(){return this;},eq(){return this;},
    async maybeSingle(){return {data:row,error:null};},
    insert(v){writes.push(['insert',v]);row={...v};return Promise.resolve({error:null});},
    update(v){writes.push(['update',v]);row={...row,...v};return {eq:async()=>({error:null})};},
  };
  const api={rpc:async()=>({data:null,error:{code:'PGRST202',message:'not found'}}),from:()=>table};
  const now=new Date('2026-10-21T12:00:00Z');
  const first=await claimWebhookEvent(api,'evt_test_0004','invoice.paid',now);
  assert.deepEqual([first.outcome,first.legacy],['claimed',true]);
  assert.equal((await claimWebhookEvent(api,'evt_test_0004','invoice.paid',new Date('2026-10-21T12:01:00Z'))).outcome,'busy');
  assert.equal(await finishWebhookEvent(api,'evt_test_0004',first,true),true);
  assert.equal(row.status,'processed');
  assert.equal((await claimWebhookEvent(api,'evt_test_0004','invoice.paid',now)).outcome,'processed');
  // Other database errors never fall back silently.
  const broken={rpc:async()=>({data:null,error:{code:'57014',message:'timeout'}}),from:()=>{throw new Error('no fallback');}};
  assert.equal((await claimWebhookEvent(broken,'evt_test_0005','invoice.paid')).outcome,'error');
});

test('webhook route delegates claim and completion to the shared module',()=>{
  const route=read('app/api/stripe/webhook/route.ts');
  assert.ok(route.includes('claimWebhookEvent(admin, event.id, event.type'));
  assert.ok(route.includes('finishWebhookEvent(admin, event.id, claim, true)'));
  assert.ok(route.includes('finishWebhookEvent(admin, event.id, claim, false, message)'));
  assert.ok(!route.includes('processing: true'),'an in-flight event must not be acknowledged with 200');
});
