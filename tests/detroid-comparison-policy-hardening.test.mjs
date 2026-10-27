import test from 'node:test';
import assert from 'node:assert/strict';
import {savedComparisonService} from '../lib/detroid/saved-comparison-service.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const input={leftId:'left',rightId:'right',expectedLeftRevision:3,expectedRightRevision:4};
const cmd=(node,choice)=>({requestId:node,node,choice,reason:'Reviso el contexto profesional antes de decidir.',confidence:72,assistance:'independent'});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alternative=[cmd('request','investigate'),cmd('findings','training'),cmd('commitment','check'),cmd('review','maintain')];
const make=(id,commands)=>({id,ownerId:'owner',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Fictional company',revision:commands.length,commands});
function fixture(){
 const actor={id:'owner',active:true};
 const rows=new Map([['left',make('left',original)],['right',make('right',alternative)]]);
 let access=async()=>({read:true,decide:false,configure:false});
 let policy=async()=>true;
 let calls=0;
 const deps={repository:{async read(id){return rows.get(id)??null;}},access:(...args)=>access(...args),scenario:async()=>scenario,allowSavedComparison:async(...args)=>{calls++;return policy(...args,calls)}};
 return {actor,rows,deps,service:savedComparisonService(deps),setAccess:fn=>access=fn,setPolicy:fn=>policy=fn};
}
test('true read and true policy on both checks return authorized comparison',async()=>{
 const f=fixture(),result=await f.service.compare(f.actor,input);
 assert.equal(result.kind,'saved_attempt_comparison');
 assert.deepEqual(result.left,{id:'left',revision:3});
 assert.deepEqual(result.metrics.find(metric=>metric.metric==='capacity'),{metric:'capacity',left:25,right:40,difference:15});
 assert.equal(result.decisions.find(decision=>decision.node==='commitment').sequenceDifference,1);
 assert.equal(result.decisions.find(decision=>decision.node==='request').leftConsequences.observedDeferred[0].observedSequence,2);
});
test('truthy-but-not-boolean access responses fail closed',async()=>{
 for(const read of ['yes',1,{},[],null,undefined]){
  const f=fixture();f.setAccess(async()=>read===null?null:{read,decide:true,configure:true});
  await assert.rejects(f.service.compare(f.actor,input),/NOT_FOUND/);
 }
});
test('truthy policy on the first check is never accepted',async()=>{
 for(const truthy of ['yes',1,{},[]]){
  const f=fixture();f.setPolicy(async()=>truthy);
  await assert.rejects(f.service.compare(f.actor,input),/COMPARISON_FORBIDDEN/);
 }
});
test('truthy policy on the final check is never accepted',async()=>{
 const f=fixture();f.setPolicy(async(a,l,r,calls)=>calls===1?true:'allow');
 await assert.rejects(f.service.compare(f.actor,input),/COMPARISON_FORBIDDEN/);
});
test('final policy callback mutation of decision history cannot escape the post-policy check',async()=>{
 const f=fixture();f.setPolicy(async(a,l,r,calls)=>{if(calls===2)r.commands[0].confidence=1;return true;});
 await assert.rejects(f.service.compare(f.actor,input),/REVISION_CONFLICT/);
});
test('final policy callback revision mutation is rejected without projecting',async()=>{
 const f=fixture();f.setPolicy(async(a,l,r,calls)=>{if(calls===2)r.revision=3;return true;});
 await assert.rejects(f.service.compare(f.actor,input),/REVISION_CONFLICT/);
});
test('final policy callback owner mutation fails without returning another owner record',async()=>{
 const f=fixture();f.setPolicy(async(a,l,r,calls)=>{if(calls===2)r.ownerId='intruder';return true;});
 await assert.rejects(f.service.compare(f.actor,input),/FORBIDDEN/);
});
test('final policy callback actor deactivation blocks a once-allowed request',async()=>{
 const f=fixture();f.setPolicy(async(a,l,r,calls)=>{if(calls===2)a.active=false;return true;});
 await assert.rejects(f.service.compare(f.actor,input),/FORBIDDEN/);
});
test('policy and access do not transform returned owned records when unchanged',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const responses=await Promise.all(Array.from({length:20},()=>f.service.compare(f.actor,input)));
 assert.ok(responses.every(x=>JSON.stringify(x)===JSON.stringify(responses[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
