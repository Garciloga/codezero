import test from 'node:test';
import assert from 'node:assert/strict';
import {savedComparisonService} from '../lib/detroid/saved-comparison-service.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const cmd=(node,choice)=>({node,choice,requestId:node,reason:'Reviso datos, riesgos y capacidad antes de elegir.',confidence:70,assistance:'independent'});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alternate=[cmd('request','investigate'),cmd('findings','training'),cmd('commitment','check'),cmd('review','maintain')];
const record=(id,commands=original,patch={})=>({id,ownerId:'owner',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Horizonte',revision:commands.length,commands,...patch});
const input={leftId:'a',rightId:'b',expectedLeftRevision:3,expectedRightRevision:4};
function fixture(){
 const rows=new Map([['a',record('a')],['b',record('b',alternate)]]);
 const actor={id:'owner',active:true};
 let grants=true,readCount=0,onRead=()=>{};
 const repository={async read(id){readCount++;onRead(id,readCount,rows);return structuredClone(rows.get(id)??null);}};
 const deps={repository,access:async()=>({read:grants,decide:false,configure:false}),scenario:async()=>scenario,
  allowSavedComparison:async()=>true};
 return {actor,rows,deps,service:savedComparisonService(deps),deny:()=>grants=false,onRead:fn=>onRead=fn};
}

test('only exact expected revisions of two owned personal completed attempts can be compared',async()=>{
 const f=fixture(),output=await f.service.compare(f.actor,input);
 assert.equal(output.kind,'saved_attempt_comparison');
 assert.equal(output.left.revision,3);
 assert.equal(output.right.revision,4);
 assert.equal(output.decisions.find(row=>row.node==='commitment').sequenceDifference,1);
 assert.equal(output.requiresReview,true);
 assert.equal(output.grantsIndependentEvidence,false);
 assert.ok(!JSON.stringify(output).includes('requestId'));
});

test('policy is deny by default and actor must be active before repository reads',async()=>{
 const f=fixture();delete f.deps.allowSavedComparison;
 await assert.rejects(f.service.compare(f.actor,input),/COMPARISON_FORBIDDEN/);
 await assert.rejects(f.service.compare({...f.actor,active:false},input),/FORBIDDEN/);
});

test('forbidden, foreign, organization or missing counterparts cannot be queried',async()=>{
 for(const patch of [{ownerId:'other'},{organizationId:'org-a'}]){
  const f=fixture();f.rows.set('b',{...f.rows.get('b'),...patch});
  await assert.rejects(f.service.compare(f.actor,input),/NOT_FOUND/);
 }
 const missing=fixture();missing.rows.delete('b');
 await assert.rejects(missing.service.compare(missing.actor,input),/NOT_FOUND/);
 const denied=fixture();denied.deny();
 await assert.rejects(denied.service.compare(denied.actor,input),/NOT_FOUND/);
});

test('same IDs, malformed IDs and invalid expected revisions fail closed',async()=>{
 const f=fixture();
 for(const patch of [{rightId:'a'},{leftId:'x/y'},{expectedLeftRevision:-1},{expectedRightRevision:1.5},{expectedRightRevision:Number.MAX_SAFE_INTEGER+1}])
  await assert.rejects(f.service.compare(f.actor,{...input,...patch}),/INVALID_COMPARISON/);
});

test('incompatible versions or incomplete attempts and absent scenario are rejected',async()=>{
 const f=fixture();f.rows.set('b',{...f.rows.get('b'),scenarioVersion:2});
 await assert.rejects(f.service.compare(f.actor,input),/COMPARISON_VERSION_MISMATCH/);
 const g=fixture();g.rows.set('b',record('b',alternate.slice(0,1),{revision:4}));
 await assert.rejects(g.service.compare(g.actor,input),/ATTEMPT_NOT_FINISHED/);
 const h=fixture();h.deps.scenario=async()=>null;
 await assert.rejects(h.service.compare(h.actor,input),/SCENARIO_UNAVAILABLE/);
});

test('revision changes during asynchronous verification cannot return stale comparisons',async()=>{
 const f=fixture();f.onRead((id,count,rows)=>{
  if(id==='b'&&count===4)rows.set(id,{...rows.get(id),revision:5});
 });
 await assert.rejects(f.service.compare(f.actor,input),/REVISION_CONFLICT/);
});

test('revocation during policy evaluation denies the second access check',async()=>{
 const f=fixture();f.deps.allowSavedComparison=async()=>{f.deny();return true;};
 await assert.rejects(f.service.compare(f.actor,input),/NOT_FOUND/);
});

test('overlapping comparisons are read-only, deterministic and do not corrupt attempts',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const results=await Promise.all(Array.from({length:12},()=>f.service.compare(f.actor,input)));
 assert.ok(results.every(result=>JSON.stringify(result)===JSON.stringify(results[0])));
 results[0].decisions[0].left.reason='Modified local response';
 assert.equal(JSON.stringify([...f.rows.values()]),before);
 assert.notEqual((await f.service.compare(f.actor,input)).decisions[0].left.reason,'Modified local response');
});

test('same revision with modified commands is detected as a snapshot conflict',async()=>{
 const f=fixture();f.onRead((id,count,rows)=>{
  if(id==='b'&&count===4)rows.set(id,{...rows.get(id),commands:[...rows.get(id).commands].reverse()});
 });
 await assert.rejects(f.service.compare(f.actor,input),/REVISION_CONFLICT/);
});

test('policy revocation during scenario resolution denies the final comparison',async()=>{
 const f=fixture();let granted=0;
 f.deps.allowSavedComparison=async()=>++granted===1;
 await assert.rejects(f.service.compare(f.actor,input),/COMPARISON_FORBIDDEN/);
});
