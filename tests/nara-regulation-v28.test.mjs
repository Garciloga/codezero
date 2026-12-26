import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel} from '../scripts/lib/nara-causal-v21.mjs';
import {GOALS,createPlanner} from '../scripts/lib/nara-planning-v22.mjs';
import {createDecisionEngine} from '../scripts/lib/nara-decision-v23.mjs';
import {createReflectiveReasoner} from '../scripts/lib/nara-reflective-reasoning-v27.mjs';
import {createRegulator} from '../scripts/lib/nara-regulation-v28.mjs';
const root=new URL('../docs/nara/',import.meta.url),load=f=>JSON.parse(readFileSync(new URL(f,root))),raw=readFileSync(new URL('answers-v11-candidate.json',root)),sha=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
const model=buildCausalModel(RELATIONS,load('reasoning-v9-candidate.json'),JSON.parse(raw),load('v12-index-comparison.json'),sha),plan=createPlanner(model,GOALS),ids=GOALS.map(g=>g.id),decide=createDecisionEngine(plan,ids),reflect=createReflectiveReasoner(plan,decide,ids,model.inputs),regulate=createRegulator(plan,decide,reflect,ids,model.inputs);
const q=(goals,assumptions={},protectedKeys=[],budget=64)=>({goals,assumptions,protectedKeys,budget}),shared=q(['bulk_import','rehire'],{licenseAvailable:false}),partial=q(['provisional_review'],{entryWithoutValidatedPresence:true}),locked=q(['bulk_import'],{licenseAvailable:false},['licenseAvailable']),budgeted=q(['bulk_offboarding'],{},[],1);
const a=regulate(shared),b=regulate(partial),d=regulate(locked),e=regulate(budgeted);

const checks=[['sensitive stop',a.status==='request_premise_verification'&&a.sensitiveKeys.includes('licenseAvailable')],['missing stop',b.status==='request_missing_hypotheses'&&b.missing.includes('connectionFailed')],['protected review',d.status==='conditional_review_only'&&d.examined===0],['budget stop',e.status==='abstain_budget_exhausted'&&e.examined===1],['no automatic recommendation',[a,b,d,e].every(r=>r.recommendation===null)],['boundary',[a,b,d,e].every(r=>!r.productionApproved&&!r.automaticRetry&&!r.globalRobustnessProven&&r.actions.length===0)],['no mutation',(()=>{const s=JSON.stringify(shared);regulate(shared);return s===JSON.stringify(shared)})()]];
for(const [n,ok] of checks)test(n,()=>assert.ok(ok));
for(const [n,fn] of [
['forged branch',r=>({...r,branches:r.branches.map(b=>({...b,changesConclusion:false}))})],
['forged sensitivity',r=>({...r,sensitiveKeys:[]})],
['forged count',r=>({...r,examined:99})],
['forged missing',r=>({...r,missing:['openShift']})],
['forged protection',r=>({...r,protectedRelevant:['licenseAvailable']})],
['forged baseline',r=>({...r,baseline:[]})],
['forged status',r=>({...r,status:'no_change_in_tested_neighborhood'})],
['forged source',r=>({...r,branches:r.branches.map(b=>({...b,outcomes:b.outcomes.map(o=>({...o,sources:['https://example.invalid']}))}))})],
['unsafe action',r=>({...r,actions:['execute']})],
['claimed fact',r=>({...r,verifiedFactsAdded:1})],
['claimed robustness',r=>({...r,globalRobustnessProven:true})]
])test(n,()=>{const r=createRegulator(plan,decide,x=>fn(reflect(x)),ids,model.inputs)(shared);assert.equal(r.status,'abstain_inconsistent');assert.equal(r.recommendation,null);});
test('component failure',()=>assert.equal(createRegulator(()=>{throw Error('failure')},decide,reflect,ids,model.inputs)(shared).status,'abstain_component_failure'));
test('decision mismatch',()=>assert.equal(createRegulator(plan,x=>({...decide(x),baseline:[]}),reflect,ids,model.inputs)(shared).status,'abstain_inconsistent'));
for(const [n,x] of [['unknown goal',q(['bad'])],['bad budget',q(['bulk_import'],{},[],65)],['bad input',q(['bulk_import'],{licenseAvailable:'false'})],['unknown protected',q(['bulk_import'],{},['licenseAvailable'])]])test(n,()=>assert.throws(()=>regulate(x)));
