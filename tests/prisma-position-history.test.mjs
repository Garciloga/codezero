import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {positionArc,relationKey,POSITION_TREE_KEYS} from '../lib/prisma-evolution/position-trees.ts';
import {createPositionService,replayPosition,consequenceLedger,positionAttemptId,positionOfAttempt,positionFingerprints,positionVersionResolver} from '../lib/prisma-evolution/position-history.ts';

const approved=p=>positionArc(p).map(ch=>({...ch,status:'approved'}));
async function play(position,pick,{repo=memoryRepository(),nonce='abc123'}={}){
  const id=positionAttemptId(position,nonce), svc=createPositionService(position,repo,approved(position));
  let v=await svc.start({attemptId:id,actorId:'u1',role:'employee',experience:'practiced'}),seq=0;
  while(!v.finishedArc&&seq<90){
    const c=pick(v)??v.node.choices[0];
    v=await svc.decide(id,'u1',v.revision,{requestId:'r'+seq++,node:v.node.node,choice:c.id,reason:'Evalúo las consecuencias.',confidence:55,assistance:'independent'});
  }
  return {id,repo,svc,attempt:await repo.load(id)};
}
const prefer=order=>v=>order.map(id=>v.node.choices.find(c=>c.id===id)).find(Boolean);
const fast=prefer(['accelerate','silence','trade']);
const careful=prefer(['mend-relationship','revisit','legacy-revisit','ally-support','repair','rectify','verify','verify-scope','disclose','sustain']);

test('attempt ids are namespaced per position and cannot cross trees',async()=>{
  assert.equal(positionOfAttempt(positionAttemptId('developer','abc123')),'developer');
  assert.equal(positionOfAttempt('pe-s01-xyz'),null);
  assert.throws(()=>positionAttemptId('nope','abc123'));
  const repo=memoryRepository(), svc=createPositionService('pre_sales',repo,approved('pre_sales'));
  await assert.rejects(svc.start({attemptId:positionAttemptId('developer','abc123'),actorId:'u',role:'employee',experience:'new'}),/ATTEMPT_NOT_FOUND/);
  const {attempt}=await play('developer',careful);
  assert.throws(()=>replayPosition('pre_sales',attempt,approved('pre_sales')),/MISMATCH/);
});

test('draft chapters are never playable through the position service',async()=>{
  const svc=createPositionService('developer',memoryRepository());
  await assert.rejects(svc.start({attemptId:positionAttemptId('developer','abc123'),actorId:'u',role:'employee',experience:'new'}));
});

test('persistence: stored commands replay deterministically; stale revision is rejected; other owner cannot read',async()=>{
  const {id,repo,svc,attempt}=await play('account_manager',fast);
  const a=replayPosition('account_manager',attempt,approved('account_manager'));
  const b=replayPosition('account_manager',structuredClone(attempt),approved('account_manager'));
  assert.deepEqual(a.map(r=>r.worldAfter),b.map(r=>r.worldAfter));
  await assert.rejects(svc.decide(id,'u1',attempt.revision-1,{requestId:'late',node:'brief',choice:'verify',reason:'x',confidence:1,assistance:'independent'}));
  await assert.rejects(svc.decide(id,'intruder',attempt.revision,{requestId:'z',node:'brief',choice:'verify',reason:'x',confidence:1,assistance:'independent'}),/ATTEMPT_NOT_FOUND/);
});

test('relationships accumulate and unlock/close level-4+ options',async()=>{
  const bad=await play('key_account_manager',fast), good=await play('key_account_manager',careful);
  const wb=replayPosition('key_account_manager',bad.attempt,approved('key_account_manager')).at(-1).worldAfter;
  const wg=replayPosition('key_account_manager',good.attempt,approved('key_account_manager')).at(-1).worldAfter;
  assert.ok(wb.relations[relationKey('key_account_manager','counterpart')]<0);
  assert.ok(wg.relations[relationKey('key_account_manager','lead')]>=2);
  const used=(att)=>att.runs.flatMap(r=>r.commands.map(c=>c.choice));
  assert.ok(used(good.attempt).includes('ally-support'),'trust earned opens support');
  assert.ok(!used(bad.attempt).includes('ally-support'));
});

test('ledger traces immediate, deferred, recovered and relationship effects to recorded decisions without spoilers',async()=>{
  const {attempt}=await play('developer',v=>v.chapter.order===1?fast(v):careful(v));
  const played=replayPosition('developer',attempt,approved('developer'));
  const m3=consequenceLedger(played,3), m12=consequenceLedger(played,12);
  for(const k of ['immediate','deferred','recovered','relationship'])assert.ok(m12.totals[k]>0,k);
  assert.ok(m3.entries.filter(e=>e.kind==='deferred').every(e=>e.month<=3));
  assert.ok(m12.totals.deferred>m3.totals.deferred);
  const ids=new Set(attempt.runs.flatMap(r=>r.commands.map(c=>c.choice)));
  assert.ok(m12.entries.every(e=>ids.has(e.choice)),'every consequence maps to a stored decision');
  assert.ok(m3.pendingVisible.every(h=>!/_m(6|9|12)$/.test(h)));
});

test('version compatibility: an attempt played on a retired version replays on it',async()=>{
  const position='onboarding',arc=approved(position);
  const v1={...arc[0],contentVersion:0,status:'retired'};
  const resolve=positionVersionResolver(position,[v1]);
  assert.equal(resolve(0,arc[0].key,0),v1);
  assert.equal(resolve(1,arc[0].key,0),null,'index mismatch never resolves');
  assert.throws(()=>positionVersionResolver(position,[arc[0]]),/DUPLICATE/);
});

test('fingerprints are stable and unique for all 96 chapters',()=>{
  const all=POSITION_TREE_KEYS.flatMap(p=>positionFingerprints(p));
  assert.equal(all.length,96);
  assert.equal(new Set(all.map(x=>x.fingerprint)).size,96);
  assert.deepEqual(positionFingerprints('sdr_bdr'),positionFingerprints('sdr_bdr'));
});
