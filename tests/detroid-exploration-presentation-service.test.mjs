import test from 'node:test';
import assert from 'node:assert/strict';
import {explorationPresentationService} from '../lib/detroid/exploration-presentation-service.ts';
import {presentExploration} from '../lib/detroid/exploration-presentation.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const cmd=(node,choice,id=node)=>({node,choice,requestId:id,reason:'PRIVADO: consulté datos y tomé una decisión informada.',confidence:61,assistance:'independent'});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alternative=[cmd('request','investigate','alt1'),cmd('findings','training','alt2'),cmd('commitment','check','alt3'),cmd('review','maintain','alt4')];
const request=(commands=[])=>({attemptId:'saved_1',expectedRevision:3,exploration:{forkSequence:1,commands}});
const actor={id:'owner',active:true};
const attempt=()=>({id:'saved_1',revision:3,ownerId:'owner',organizationId:null,company:'Ejemplo',scenarioId:scenario.id,scenarioVersion:scenario.version,commands:structuredClone(original)});
function fixture(){
 const rows=new Map([['saved_1',attempt()]]);
 let reads=0,accesses=0,policies=0;
 let policy=async()=>true,access=async()=>({read:true,decide:true,configure:false});
 let scenarioFn=async()=>scenario,read=async id=>structuredClone(rows.get(id)??null);
 const deps={repository:{async read(id){reads++;return read(id,reads)}},
  async access(...args){accesses++;return access(...args,accesses)},
  async scenario(...args){return scenarioFn(...args)},
  async allowExploration(...args){policies++;return policy(...args,policies)} };
 return {rows,deps,service:explorationPresentationService(deps),policy:fn=>policy=fn,access:fn=>access=fn,
  scenario:fn=>scenarioFn=fn,read:fn=>read=fn,counts:()=>({reads,accesses,policies})};
}
test('authorized owner receives only open fork choices and verified record revision',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const result=await f.service.explore(actor,request());
 assert.deepEqual(result,{id:'saved_1',revision:3,...presentExploration(scenario,original,request().exploration,true)});
 assert.equal(result.schemaVersion,1);assert.equal(result.status,'in_progress');
 assert.equal(result.current.id,'request');assert.equal(result.outcomeDifferences,null);
 assert.deepEqual(result.current.choices.map(v=>v.id),['investigate','promise','escalate']);
 assert.deepEqual(f.counts(),{reads:2,accesses:3,policies:2});
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
test('complete alternative gives only simulated differences with visited private reasoning',async()=>{
 const f=fixture(),result=await f.service.explore(actor,request(alternative));
 assert.equal(result.status,'completed');
 assert.deepEqual(result.outcomeDifferences.find(v=>v.metric==='capacity'),{metric:'capacity',original:25,alternative:40,difference:15});
 assert.equal(result.grantsIndependentEvidence,false);
 assert.ok(JSON.stringify(result).includes('PRIVADO:')); // private to owner only
 for(const hidden of ['"requestId"','"pending"','"coordination"','"rubric"'])assert.ok(!JSON.stringify(result).includes(hidden));
});
test('missing policy or non-boolean policy responses fail closed',async()=>{
 const f=fixture();delete f.deps.allowExploration;
 await assert.rejects(f.service.explore(actor,request()),/EXPLORATION_FORBIDDEN/);
 for(const value of ['yes',1,{},[],false]){
  const g=fixture();g.policy(async()=>value);
  await assert.rejects(g.service.explore(actor,request()),/EXPLORATION_FORBIDDEN/);
  const h=fixture();h.policy(async(_actor,_attempt,call)=>call===1?true:value);
  await assert.rejects(h.service.explore(actor,request()),/EXPLORATION_FORBIDDEN/);
 }
});
test('unauthorized owner, corporate attempt and missing record are not discoverable',async()=>{
 for(const patch of [{ownerId:'other'},{organizationId:'enterprise'}]){
  const f=fixture();f.rows.set('saved_1',{...f.rows.get('saved_1'),...patch});
  await assert.rejects(f.service.explore(actor,request()),/NOT_FOUND/);
 }
 const f=fixture();f.rows.clear();await assert.rejects(f.service.explore(actor,request()),/NOT_FOUND/);
 await assert.rejects(fixture().service.explore({id:'other',active:true},request()),/NOT_FOUND/);
});
test('read and decide must both be exactly true at every access check',async()=>{
 for(const rights of [{read:true,decide:false},{read:'yes',decide:true},{read:true,decide:'allow'},null]){
  const f=fixture();f.access(async()=>rights);
  await assert.rejects(f.service.explore(actor,request()),/NOT_FOUND/);
 }
 const g=fixture();g.access(async(_actor,_attempt,call)=>({read:true,decide:call!==3}));
 await assert.rejects(g.service.explore(actor,request()),/NOT_FOUND/);
});
test('inactive or changing actor identity is rejected, even late in policy evaluation',async()=>{
 await assert.rejects(fixture().service.explore({...actor,active:false},request()),/FORBIDDEN/);
 const f=fixture(),modified={...actor};f.policy(async(_actor,_attempt,call)=>{if(call===2)modified.active=false;return true});
 await assert.rejects(f.service.explore(modified,request()),/FORBIDDEN/);
 const g=fixture(),modifiedId={...actor};g.policy(async(_actor,_attempt,call)=>{if(call===2)modifiedId.id='intruder';return true});
 await assert.rejects(g.service.explore(modifiedId,request()),/FORBIDDEN/);
});
test('malformed ID, revision, fork and command bounds fail before repository read',async()=>{
 const bad=[null,{}, {...request(),attemptId:'x/y'},{...request(),expectedRevision:-1},
  {...request(),expectedRevision:1.2},{...request(),exploration:null},
  {...request(),exploration:{forkSequence:0,commands:[]}},
  {...request(),exploration:{forkSequence:1,commands:5}},
  {...request(),exploration:{forkSequence:1,commands:Array(1025).fill(null)}}];
 for(const item of bad){const f=fixture();await assert.rejects(f.service.explore(actor,item),/INVALID_EXPLORATION_REQUEST/);assert.equal(f.counts().reads,0)}
});
test('stale revision and altered scenario identity reject before rendering',async()=>{
 const f=fixture();await assert.rejects(f.service.explore(actor,{...request(),expectedRevision:2}),/REVISION_CONFLICT/);
 const g=fixture();g.scenario(async()=>({...scenario,version:2}));
 await assert.rejects(g.service.explore(actor,request()),/SCENARIO_UNAVAILABLE/);
});
test('unfinished source attempt is never eligible for alternate path projections',async()=>{
 const f=fixture();f.rows.set('saved_1',{...f.rows.get('saved_1'),commands:original.slice(0,2)});
 await assert.rejects(f.service.explore(actor,request()),/ATTEMPT_NOT_FINISHED/);
});
test('changing stored revision while policy resolves produces no output',async()=>{
 const f=fixture();f.read(async id=>f.rows.get(id));
 f.scenario(async()=>{f.rows.get('saved_1').revision=4;return scenario});
 await assert.rejects(f.service.explore(actor,request()),/REVISION_CONFLICT/);
});
test('mutating reused original command during final policy check is detected',async()=>{
 const f=fixture();f.read(async id=>f.rows.get(id));
 f.policy(async(_actor,_attempt,call)=>{if(call===2)f.rows.get('saved_1').commands[0].reason='EXTERNALLY MUTATED';return true});
 await assert.rejects(f.service.explore(actor,request()),/REVISION_CONFLICT/);
});
test('invalid alternative cannot change the original attempt, including stale and reused requests',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 await assert.rejects(f.service.explore(actor,request([cmd('review','recover','new')])),/STALE_DECISION/);
 await assert.rejects(f.service.explore(actor,request([cmd('request','investigate','request')])),/EXPLORATION_REQUEST_REUSED/);
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
test('concurrent read-only explorations are identical and never update the saved source',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const results=await Promise.all(Array.from({length:16},()=>f.service.explore(actor,request(alternative))));
 assert.ok(results.every(r=>JSON.stringify(r)===JSON.stringify(results[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
