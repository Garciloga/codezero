import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const actor=()=>({id:'learner',active:true});
const commands=[
 {requestId:'r1',node:'request',choice:'promise',reason:'PRIVATE_STORED_REASON never for unauthorized actors',confidence:65,assistance:'independent'},
 {requestId:'r2',node:'commitment',choice:'check',reason:'I verify capacity and define clear owners.',confidence:65,assistance:'independent'},
 {requestId:'r3',node:'review',choice:'recover',reason:'I acknowledge deviations and verify recovery.',confidence:65,assistance:'independent'},
];
const input={forkSequence:2,commands:[]};
const original=()=>({id:'attempt-1',ownerId:'learner',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:FIRST_CHAPTER.version,company:'Fictional business',revision:3,commands:structuredClone(commands)});
function fixture(){
 const rows=new Map([['attempt-1',original()]]);let read=true,decide=true,policy=true;
 let readFn=id=>structuredClone(rows.get(id)??null),accessFn=async()=>({read,decide,configure:false});
 let policyFn=async()=>policy;let reads=0,accesses=0,policies=0,writes=0;
 const deps={repository:{async read(id){reads++;return readFn(id,reads)},async insert(){writes++;return true},async compareAndSwap(){writes++;return true}},
  async access(...args){accesses++;return accessFn(...args,accesses)},
  async scenario(id,version){return id===FIRST_CHAPTER.id&&version===FIRST_CHAPTER.version?FIRST_CHAPTER:null},
  async allowExploration(...args){policies++;return policyFn(...args,policies)}};
 return {rows,deps,service:attemptService(deps),setRead:(v)=>read=v,setDecide:(v)=>decide=v,
  setPolicy:(v)=>policy=v,onPolicy:(f)=>policyFn=f,onAccess:(f)=>accessFn=f,onRead:(f)=>readFn=f,
  counts:()=>({reads,accesses,policies,writes})};
}
test('authorized original exploration remains compatible and read-only',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const report=await f.service.explore(actor(),'attempt-1',input);
 assert.equal(report.kind,'exploration');assert.equal(report.grantsIndependentEvidence,false);
 assert.equal(report.journey.nodes[0].decision.reason,commands[0].reason);assert.equal(report.revision,3);
 assert.deepEqual(f.counts(),{reads:2,accesses:4,policies:2,writes:0});
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
test('absent exploration policy fails closed',async()=>{
 const f=fixture();delete f.deps.allowExploration;
 await assert.rejects(f.service.explore(actor(),'attempt-1',input),/EXPLORATION_FORBIDDEN/);
});
test('only exact true policy is valid during both asynchronous checks',async()=>{
 for(const bad of ['yes',1,{},[],false]){
  const f=fixture();f.setPolicy(bad);
  await assert.rejects(f.service.explore(actor(),'attempt-1',input),/EXPLORATION_FORBIDDEN/);
  const g=fixture();g.onPolicy(async (_a,_row,call)=>call===1?true:bad);
  await assert.rejects(g.service.explore(actor(),'attempt-1',input),/EXPLORATION_FORBIDDEN/);
 }
});
test('read revocation during first policy suppresses private exploration result',async()=>{
 const f=fixture();f.onPolicy(async()=>{f.setRead(false);return true});
 await assert.rejects(f.service.explore(actor(),'attempt-1',input),/NOT_FOUND/);
});
test('read revocation during final policy suppresses private exploration result',async()=>{
 const f=fixture();f.onPolicy(async(_a,_row,count)=>{if(count===2)f.setRead(false);return true});
 await assert.rejects(f.service.explore(actor(),'attempt-1',input),/NOT_FOUND/);
});
test('decide revocation during final policy blocks private exploration',async()=>{
 const f=fixture();f.onPolicy(async(_a,_row,count)=>{if(count===2)f.setDecide(false);return true});
 await assert.rejects(f.service.explore(actor(),'attempt-1',input),/FORBIDDEN/);
});
test('actor inactive or truthy-but-not-boolean active is forbidden',async()=>{
 for(const active of [false,'yes',1,null,undefined]){
  const f=fixture();await assert.rejects(f.service.explore({id:'learner',active},'attempt-1',input),/FORBIDDEN/);
  assert.equal(f.counts().reads,0);
 }
});
test('actor deactivated or renamed during final policy cannot receive private response',async()=>{
 for(const change of [a=>a.active=false,a=>a.id='intruder',a=>a.active='yes']){
  const f=fixture(),a=actor();f.onPolicy(async(_user,_row,count)=>{if(count===2)change(a);return true});
  await assert.rejects(f.service.explore(a,'attempt-1',input),/FORBIDDEN/);
 }
});
test('stale revision during policy cannot return earlier saved history',async()=>{
 const f=fixture();f.onPolicy(async(_a,_row,count)=>{if(count===1)f.rows.get('attempt-1').revision=2;return true});
 await assert.rejects(f.service.explore(actor(),'attempt-1',input),/REVISION_CONFLICT/);
});
test('mutable history edited under same revision is rejected',async()=>{
 const f=fixture();f.onRead((id)=>f.rows.get(id));
 f.onPolicy(async(_a,_row,count)=>{if(count===2)f.rows.get('attempt-1').commands[0].reason='ALTERED PRIVATE REASON';return true});
 await assert.rejects(f.service.explore(actor(),'attempt-1',input),/REVISION_CONFLICT/);
});
test('record removed, ownership changed or org scope changed during policy blocks exploration',async()=>{
 for(const mutator of [rows=>rows.delete('attempt-1'),rows=>rows.get('attempt-1').ownerId='intruder',rows=>rows.get('attempt-1').organizationId='org-b']){
  const f=fixture();f.onPolicy(async()=>{mutator(f.rows);return true});
  await assert.rejects(f.service.explore(actor(),'attempt-1',input),/NOT_FOUND/);
 }
});
test('revoked read at final access callback blocks data return',async()=>{
 const f=fixture();f.onAccess(async(_a,_row,count)=>({read:count!==3,decide:true}));
 await assert.rejects(f.service.explore(actor(),'attempt-1',input),/NOT_FOUND/);
});
test('16 parallel authorized explorations produce deterministic read-only results',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const reports=await Promise.all(Array.from({length:16},()=>f.service.explore(actor(),'attempt-1',input)));
 assert.ok(reports.every(x=>JSON.stringify(x)===JSON.stringify(reports[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);assert.equal(f.counts().writes,0);
});
