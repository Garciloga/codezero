import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {savedComparisonService} from '../lib/detroid/saved-comparison-service.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';

const cmd=(node,choice,id=node)=>({requestId:id,node,choice,
  reason:'Verifico las responsabilidades y consecuencias antes de comprometer recursos.',
  confidence:67,assistance:'independent'});
const routeA=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const routeB=[cmd('request','investigate'),cmd('findings','training'),cmd('commitment','check'),cmd('review','maintain')];
const owner={id:'owner',active:true};
const expected={leftId:'attempt_a',rightId:'attempt_b',expectedLeftRevision:3,expectedRightRevision:4};

function fixture(){
 const rows=new Map();let canRead=true,policy=true,readCount=0,writeCount=0;
 const repository={
  async read(id){readCount++;return structuredClone(rows.get(id)??null);},
  async insert(value){if(rows.has(value.id))return false;rows.set(value.id,structuredClone(value));writeCount++;return true;},
  async compareAndSwap(id,revision,next){if(rows.get(id)?.revision!==revision)return false;rows.set(id,structuredClone(next));writeCount++;return true;},
 };
 const access=async(actor,attempt)=>({read:canRead&&(actor.id===attempt.ownerId||attempt.organizationId==='org_a'&&actor.id==='leader'),
  decide:actor.id===attempt.ownerId,configure:actor.id===attempt.ownerId});
 const load=async(id,version)=>id===scenario.id&&version===scenario.version?scenario:null;
 const deps={repository,access,scenario:load};
 const comparisonDeps={repository,access,scenario:load,allowSavedComparison:async()=>policy};
 return {rows,repository,deps,comparisonDeps,service:attemptService(deps),compare:savedComparisonService(comparisonDeps),
  denyRead:()=>canRead=false,denyPolicy:()=>policy=false,writeCount:()=>writeCount,readCount:()=>readCount};
}
async function start(f,id,org=null){return f.service.start(owner,{id,organizationId:org,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Horizonte'});}
async function apply(f,id,commands){for(const [revision,command] of commands.entries())await f.service.submit(owner,id,revision,command);}
async function pair(f){await start(f,'attempt_a');await start(f,'attempt_b');await apply(f,'attempt_a',routeA);await apply(f,'attempt_b',routeB);}

test('two real persisted finished attempts compare by same scenario and revision',async()=>{
 const f=fixture();await pair(f);
 const before=f.writeCount();const result=await f.compare.compare(owner,expected);
 assert.equal(result.kind,'saved_attempt_comparison');
 assert.equal(result.decisions.find(x=>x.node==='commitment').sequenceDifference,1);
 assert.deepEqual(result.metrics.find(x=>x.metric==='capacity'),{metric:'capacity',left:25,right:40,difference:15});
 assert.equal(result.decisions.find(x=>x.node==='request').leftConsequences.observedDeferred[0].observedSequence,2);
 assert.equal(result.grantsIndependentEvidence,false);assert.equal(f.writeCount(),before);
});

test('comparison is denied until both attempts complete the actual engine DAG',async()=>{
 const f=fixture();await start(f,'attempt_a');await start(f,'attempt_b');
 await apply(f,'attempt_a',routeA);await apply(f,'attempt_b',routeB.slice(0,2));
 await assert.rejects(f.compare.compare(owner,{...expected,expectedRightRevision:2}),/ATTEMPT_NOT_FINISHED/);
 await f.service.submit(owner,'attempt_b',2,routeB[2]);await f.service.submit(owner,'attempt_b',3,routeB[3]);
 assert.equal((await f.compare.compare(owner,expected)).kind,'saved_attempt_comparison');
});

test('renaming a saved attempt invalidates old comparison revisions without altering history',async()=>{
 const f=fixture();await pair(f);const existing=structuredClone(f.rows.get('attempt_a').commands);
 await f.service.rename(owner,'attempt_a',3,'Otro nombre');
 await assert.rejects(f.compare.compare(owner,expected),/REVISION_CONFLICT/);
 const result=await f.compare.compare(owner,{...expected,expectedLeftRevision:4});
 assert.equal(result.left.revision,4);assert.deepEqual(f.rows.get('attempt_a').commands,existing);
});

test('matching idempotent submit retry preserves committed revisions and comparability',async()=>{
 const f=fixture();await pair(f);const before=f.writeCount();
 const resumed=await f.service.submit(owner,'attempt_a',0,routeA[0]);
 assert.equal(resumed.revision,3);assert.equal(f.writeCount(),before);
 assert.equal((await f.compare.compare(owner,expected)).left.revision,3);
});

test('an owned organization attempt cannot be compared as a personal attempt',async()=>{
 const f=fixture();await start(f,'attempt_a','org_a');await start(f,'attempt_b');
 await apply(f,'attempt_a',routeA);await apply(f,'attempt_b',routeB);
 await assert.rejects(f.compare.compare(owner,expected),/NOT_FOUND/);
 const leader={id:'leader',active:true};
 await assert.rejects(f.compare.compare(leader,expected),/NOT_FOUND/);
});

test('another actor cannot compare or infer the paired personal attempts',async()=>{
 const f=fixture();await pair(f);
 await assert.rejects(f.compare.compare({id:'intruder',active:true},expected),/NOT_FOUND/);
 await assert.rejects(f.compare.compare({...owner,active:false},expected),/FORBIDDEN/);
});

test('revoked read permission on stored attempts prevents any comparison',async()=>{
 const f=fixture();await pair(f);f.denyRead();
 await assert.rejects(f.compare.compare(owner,expected),/NOT_FOUND/);
});

test('comparison policy denies by default and when switched off after attempts are complete',async()=>{
 const f=fixture();await pair(f);delete f.comparisonDeps.allowSavedComparison;
 await assert.rejects(f.compare.compare(owner,expected),/COMPARISON_FORBIDDEN/);
 const g=fixture();await pair(g);g.denyPolicy();
 await assert.rejects(g.compare.compare(owner,expected),/COMPARISON_FORBIDDEN/);
});

test('stale in-flight revision and changed choice cannot overwrite committed attempt',async()=>{
 const f=fixture();await start(f,'attempt_a');
 const a=routeA[0],b=cmd('request','investigate','r_other');
 const outcomes=await Promise.allSettled([f.service.submit(owner,'attempt_a',0,a),f.service.submit(owner,'attempt_a',0,b)]);
 assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(f.rows.get('attempt_a').revision,1);
 assert.equal(f.rows.get('attempt_a').commands.length,1);
});

test('parallel read-only comparisons preserve all committed rows and return identical results',async()=>{
 const f=fixture();await pair(f);const before=JSON.stringify([...f.rows.values()]),writes=f.writeCount();
 const results=await Promise.all(Array.from({length:16},()=>f.compare.compare(owner,expected)));
 assert.ok(results.every(x=>JSON.stringify(x)===JSON.stringify(results[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);assert.equal(f.writeCount(),writes);
});
