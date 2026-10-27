import test from 'node:test';
import assert from 'node:assert/strict';
import {privateComparison,decodeComparisonSelection} from '../lib/detroid/private-comparison.ts';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
const actor={id:'learner',active:true};
function fixture(){
 const commands=[['request','promise'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({node,choice,requestId:`r${i}`,reason:'Verifico capacidad y compromisos antes de decidir.',confidence:70,assistance:'independent'}));
 const left={id:'left',ownerId:actor.id,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,revision:3,commands,company:'Empresa'};
 const rows=[left,{...structuredClone(left),id:'right'}];let allowed=true,called=0;
 return {rows,input:{left:{id:'left',revision:3},right:{id:'right',revision:3}},
  deps:{readPair:async()=>structuredClone(rows),scenario:async()=>FIRST_CHAPTER,allowed:async()=>allowed,compare:(...args)=>{called++;return compareSavedAttempts(...args);}},
  revoke:()=>allowed=false,calls:()=>called};
}
test('private comparison uses saved histories and delegates solely to F1 comparator',async()=>{
 const f=fixture();const result=await privateComparison(f.deps,actor,f.input);
 assert.equal(result.kind,'saved_attempt_comparison');assert.equal(result.grantsIndependentEvidence,false);assert.equal(f.calls(),1);
 f.revoke();await assert.rejects(privateComparison(f.deps,actor,f.input),/FORBIDDEN/);assert.equal(f.calls(),1);
});
test('comparison rejects foreign owners, either organization, stale revisions, versions and unfinished records',async()=>{
 for(const [patch,error] of [[{ownerId:'other'},'NOT_FOUND'],[{organizationId:'org-a'},'NOT_FOUND'],[{organizationId:'org-b'},'NOT_FOUND'],[{revision:4},'REVISION_CONFLICT'],[{scenarioVersion:2},'COMPARISON_VERSION_MISMATCH'],[{commands:[]},'ATTEMPT_NOT_FINISHED']]){
  const f=fixture();Object.assign(f.rows[1],patch);await assert.rejects(privateComparison(f.deps,actor,f.input),new RegExp(error));
 }
 const f=fixture();await assert.rejects(privateComparison(f.deps,{...actor,active:false},f.input),/FORBIDDEN/);
 await assert.rejects(privateComparison(f.deps,actor,{...f.input,right:f.input.left}),/INVALID_COMPARISON/);
});
test('comparison transport rejects caller metrics, events, context and evaluation policy',()=>{
 const {input}=fixture();assert.deepEqual(decodeComparisonSelection(input),input);
 for(const extra of [{metrics:[]},{events:[]},{policy:'relaxed'},{organizationId:'org-a'}])assert.equal(decodeComparisonSelection({...input,...extra}),null);
 assert.equal(decodeComparisonSelection({...input,left:{...input.left,commands:[]}}),null);
});
