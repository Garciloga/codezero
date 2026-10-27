import test from 'node:test';
import assert from 'node:assert/strict';
import {savedComparisonService} from '../lib/detroid/saved-comparison-service.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';

const cmd=(node,choice)=>({node,choice,requestId:node,reason:'Revisión privada de riesgos y compromisos.',confidence:72,assistance:'independent'});
const left=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const right=[cmd('request','investigate'),cmd('findings','training'),cmd('commitment','check'),cmd('review','maintain')];
const record=(id,commands)=>({id,ownerId:'owner',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Empresa simulada',revision:commands.length,commands});
const selection={leftId:'left',rightId:'right',expectedLeftRevision:3,expectedRightRevision:4};
function fixture(){
 const rows=new Map([['left',record('left',left)],['right',record('right',right)]]);
 const actor={id:'owner',active:true};const read={left:true,right:true};
 let policyCalls=0,accessCalls=0,reads=0;
 let policy=async()=>true,access=async(_,attempt)=>({read:read[attempt.id]});
 const deps={
  repository:{async read(id){reads++;return structuredClone(rows.get(id)??null);}},
  async access(...args){accessCalls++;return access(...args);},
  async scenario(){return scenario;},
  async allowSavedComparison(...args){policyCalls++;return policy(...args,policyCalls);},
 };
 return {rows,read,actor,deps,compare:savedComparisonService(deps),policy:fn=>policy=fn,access:fn=>access=fn,
  counts:()=>({policyCalls,accessCalls,reads})};
}

test('final policy revocation of right attempt denies output after second reads',async()=>{
 const f=fixture();f.policy(async(_actor,_left,_right,call)=>{if(call===2)f.read.right=false;return true;});
 await assert.rejects(f.compare.compare(f.actor,selection),/NOT_FOUND/);
 assert.equal(f.counts().policyCalls,2);
});
test('final policy revocation of left attempt also denies output',async()=>{
 const f=fixture();f.policy(async(_actor,_left,_right,call)=>{if(call===2)f.read.left=false;return true;});
 await assert.rejects(f.compare.compare(f.actor,selection),/NOT_FOUND/);
});
test('access rights must be strictly true at the final recheck',async()=>{
 const f=fixture();f.access(async(_actor,attempt)=>{
  if(f.counts().policyCalls===2&&attempt.id==='right')return {read:'yes'};
  return {read:true};
 });
 await assert.rejects(f.compare.compare(f.actor,selection),/NOT_FOUND/);
});
test('final access callback deactivating the actor cannot return the comparison',async()=>{
 const f=fixture();f.access(async(_actor,attempt)=>{
  if(f.counts().policyCalls===2&&attempt.id==='right')f.actor.active=false;
  return {read:true};
 });
 await assert.rejects(f.compare.compare(f.actor,selection),/FORBIDDEN/);
});
test('final access callback mutating shared history with unchanged revision is rejected',async()=>{
 const f=fixture();
 f.deps.repository.read=async id=>f.rows.get(id)??null;
 f.access(async(_actor,attempt)=>{
  if(f.counts().policyCalls===2&&attempt.id==='right')attempt.commands[0].confidence=7;
  return {read:true};
 });
 await assert.rejects(f.compare.compare(f.actor,selection),/REVISION_CONFLICT/);
});
test('actor active must remain an exact boolean true, not a truthy string',async()=>{
 const f=fixture();f.policy(async(_actor,_left,_right,call)=>{if(call===2)f.actor.active='yes';return true;});
 await assert.rejects(f.compare.compare(f.actor,selection),/FORBIDDEN/);
});
test('authorized completed histories still align real metrics and never write rows',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const result=await f.compare.compare(f.actor,selection);
 assert.deepEqual(result.metrics.find(x=>x.metric==='capacity'),{metric:'capacity',left:25,right:40,difference:15});
 assert.equal(result.decisions.find(x=>x.node==='commitment').sequenceDifference,1);
 assert.equal(JSON.stringify([...f.rows.values()]),before);
 assert.equal(f.counts().policyCalls,2);
 assert.equal(f.counts().accessCalls,6);
});
test('concurrent allowed reads remain deterministic and do not alter repository rows',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const outputs=await Promise.all(Array.from({length:12},()=>f.compare.compare(f.actor,selection)));
 assert.ok(outputs.every(x=>JSON.stringify(x)===JSON.stringify(outputs[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
