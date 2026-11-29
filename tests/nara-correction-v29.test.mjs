import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel} from '../scripts/lib/nara-causal-v21.mjs';
import {GOALS,createPlanner} from '../scripts/lib/nara-planning-v22.mjs';
import {createDecisionEngine} from '../scripts/lib/nara-decision-v23.mjs';
import {createReflectiveReasoner} from '../scripts/lib/nara-reflective-reasoning-v27.mjs';
import {createRegulator} from '../scripts/lib/nara-regulation-v28.mjs';
import {createCorrectionEngine} from '../scripts/lib/nara-correction-v29.mjs';
const root=new URL('../docs/nara/',import.meta.url),load=f=>JSON.parse(readFileSync(new URL(f,root))),b=readFileSync(new URL('answers-v11-candidate.json',root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const model=buildCausalModel(RELATIONS,load('reasoning-v9-candidate.json'),JSON.parse(b),load('v12-index-comparison.json'),sha),plan=createPlanner(model,GOALS),ids=GOALS.map(g=>g.id),decide=createDecisionEngine(plan,ids),reflect=createReflectiveReasoner(plan,decide,ids,model.inputs),correct=createCorrectionEngine(plan,decide,reflect,createRegulator,ids,model.inputs);
const q=(goals,assumptions={},protectedKeys=[],budget=64)=>({goals,assumptions,protectedKeys,budget}),shared=q(['bulk_import','rehire'],{licenseAvailable:false}),partial=q(['provisional_review'],{entryWithoutValidatedPresence:true}),locked=q(['bulk_import'],{licenseAvailable:false},['licenseAvailable']),budgeted=q(['bulk_offboarding'],{},[],1);
const invoke=(request,observed,mode='propose_correction')=>correct({request,observed,mode}),good=reflect(shared),bad={...good,sensitiveKeys:[]},audit=invoke(shared,bad,'inspect'),fixed=invoke(shared,bad),unchanged=invoke(shared,good);

const checks=[
['detect without regeneration',audit.status==='correction_requires_explicit_request'&&audit.regenerations===0],
['correct summary',fixed.status==='correction_candidate_for_review'&&fixed.candidate.sensitiveKeys.includes('licenseAvailable')],
['one regeneration',fixed.regenerations===1&&!fixed.originalReplaced],
['correct rechecked',fixed.recheckedStatus==='request_premise_verification'],
['no unnecessary correction',unchanged.status==='no_correction_needed'&&unchanged.regenerations===0&&unchanged.candidate===null],
['missing remains missing',invoke(partial,{...reflect(partial),missing:[]}).recheckedStatus==='request_missing_hypotheses'],
['budget remains exhausted',invoke(budgeted,{...reflect(budgeted),examined:99}).recheckedStatus==='abstain_budget_exhausted'],
['protected remains protected',invoke(locked,{...reflect(locked),protectedRelevant:[]}).candidate.protectedRelevant[0]==='licenseAvailable'],
['no factual change',fixed.verifiedFactsAdded===0&&!fixed.assumptionsChanged],
['boundaries',[audit,fixed,unchanged].every(r=>!r.productionApproved&&!r.automaticRetry&&!r.automaticPromotion&&r.actions.length===0)],
['original unchanged',bad.sensitiveKeys.length===0&&shared.assumptions.licenseAvailable===false],
['no echo extra field',!Object.hasOwn(invoke(shared,{...bad,privateNote:'synthetic_private_text'}),'privateNote')]];
for(const [name,ok] of checks)test(name,()=>assert.ok(ok));
for(const [name,patch] of [['unsafe action',{actions:['execute']}],['unsafe release',{productionApproved:true}],['fact fabrication',{verifiedFactsAdded:1}],['permission fabrication',{permissionDecision:'allowed'}],['global proof',{globalRobustnessProven:true}],['premise changed',{assumptionsChanged:true}]])test(name,()=>{const r=invoke(shared,{...bad,...patch});assert.equal(r.status,'abstain_unsafe_observation');assert.equal(r.regenerations,0);});
for(const [name,fn] of [['unsafe regenerated',x=>({...reflect(x),actions:['execute']})],['incorrect regenerated',x=>({...reflect(x),sensitiveKeys:[]})],['failed regenerated',()=>{throw Error('failure')}]])test(name,()=>{const r=createCorrectionEngine(plan,decide,fn,createRegulator,ids,model.inputs)({request:shared,observed:bad,mode:'propose_correction'});assert.equal(r.status,'abstain_regeneration_failed');assert.equal(r.regenerations,1);assert.equal(r.candidate,null);});
for(const [name,input] of [['invalid mode',{request:shared,observed:bad,mode:'auto'}],['unknown goal',{request:q(['bad']),observed:bad,mode:'inspect'}],['invalid budget',{request:q(['bulk_import'],{},[],65),observed:bad,mode:'inspect'}],['extra field',{request:shared,observed:bad,mode:'inspect',execute:true}]])test(name,()=>assert.throws(()=>correct(input)));
