import test from 'node:test';
import assert from 'node:assert/strict';
import {savedComparisonService} from '../lib/detroid/saved-comparison-service.ts';
const scenario={id:'sample',version:1,start:'request',initial:{trust:0},nodes:[
 {id:'request',title:'Request',choices:[{id:'promise',label:'Promise',next:'end',delta:{trust:1}}]},
 {id:'end',title:'End',terminal:true,choices:[]}
]};
const input={leftId:'left',rightId:'right',expectedLeftRevision:2,expectedRightRevision:2};
const cmd=(id)=>({requestId:id,node:'request',choice:'promise',reason:'Reviso el contexto profesional antes de decidir.',confidence:72,assistance:'independent'});
const make=(id)=>({id,ownerId:'owner',organizationId:null,scenarioId:'sample',scenarioVersion:1,company:'Fictional company',revision:2,commands:[cmd(id)]});
function fixture(){
 const actor={id:'owner',active:true};
 const rows=new Map([['left',make('left')],['right',make('right')]]);
 let access=async()=>({read:true,decide:false,configure:false});
 let policy=async()=>true;
 let calls=0;
 const deps={repository:{async read(id){return rows.get(id)??null;}},access:(...args)=>access(...args),scenario:async()=>structuredClone(scenario),allowSavedComparison:async(...args)=>{calls++;return policy(...args,calls)}};
 return {actor,rows,deps,service:savedComparisonService(deps),setAccess:fn=>access=fn,setPolicy:fn=>policy=fn};
}
test('true read and true policy on both checks return authorized comparison',async()=>{
 const f=fixture(),result=await f.service.compare(f.actor,input);
 assert.equal(result.kind,'saved_attempt_comparison');
 assert.deepEqual(result.left,{id:'left',revision:2});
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
