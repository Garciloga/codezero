import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {GOALS,createPlanner} from '../scripts/lib/nara-planning-v22.mjs';
import {createDecisionEngine} from '../scripts/lib/nara-decision-v23.mjs';
import {CONTEXT_KEYS,createContextMemory} from '../scripts/lib/nara-context-v25.mjs';
import {createAssociativeMemory} from '../scripts/lib/nara-associative-v26.mjs';
const root=new URL('../docs/nara/',import.meta.url),load=f=>JSON.parse(readFileSync(new URL(f,root))),raw=readFileSync(new URL('answers-v11-candidate.json',root)),sha=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
const model=buildCausalModel(RELATIONS,load('reasoning-v9-candidate.json'),JSON.parse(raw),load('v12-index-comparison.json'),sha),memory=createContextMemory({scope:'session_V26A',ttlMs:1000,keys:CONTEXT_KEYS}),other=createContextMemory({scope:'session_V26B',ttlMs:1000,keys:CONTEXT_KEYS}),retrieve=createAssociativeMemory(model,GOALS,memory),plan=createPlanner(model,GOALS),decide=createDecisionEngine(plan,GOALS.map(g=>g.id));
let calls=0;const kernel=r=>{calls++;return {id:'nara-cognitive-kernel-v24',kind:'decision',productionApproved:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,automaticLearning:false,actions:[],result:{decision:decide({goals:r.goals,assumptions:r.assumptions,protectedKeys:r.protectedKeys}),conditionalScenario:simulateCausal(model,r.assumptions)}}};
const s0=memory.empty(100),s1=memory.update(s0,200,0,{licenseAvailable:false,openShift:true,pocketAssigned:true,entryWithoutValidatedPresence:true,connectionFailed:true}),s2=memory.update(s1,300,1,{licenseAvailable:true}),s3=memory.update(s1,300,1,{licenseAvailable:null});
const q=(goals,assumptions={},protectedKeys=[])=>({goals,assumptions,protectedKeys});

const a=retrieve(s1,250,q(['bulk_import','rehire']),kernel),b=retrieve(s1,250,q(['provisional_review']),kernel),before=calls,conf=retrieve(s1,250,q(['bulk_import'],{licenseAvailable:true}),kernel),noCall=calls===before;
const checks=[
['shared dependency',a.origins.length===1&&a.origins[0].relatedGoals.length===2],
['relevant memory only',a.excluded.memory===4&&Object.keys(a.result.result.decision.assumptions).length===1],
['real decision',a.result.result.decision.preferred?.key==='licenseAvailable'],
['transitive dependency',b.origins.length===2&&b.result.result.conditionalScenario.conclusions.some(x=>x.effect==='hr_review_pending')],
['conflict no kernel',conf.status==='relevant_conflict_requires_explicit_update'&&noCall&&conf.result===null],
['unrelated conflict ignored',retrieve(s1,250,q(['bulk_import'],{openShift:false}),kernel).status==='selective_context_preview'],
['irrelevant current excluded',retrieve(s1,250,q(['bulk_import'],{openShift:false}),kernel).excluded.current===1],
['current origin',retrieve(s1,250,q(['bulk_import'],{licenseAvailable:false}),kernel).origins[0].origin==='current_user_hypothesis'],
['missing',retrieve(s1,250,q(['bulk_offboarding']),kernel).missing.includes('bulkOffboarding')],
['expiry',retrieve(s1,1200,q(['bulk_import']),kernel).missing.includes('licenseAvailable')],
['correction',retrieve(s2,350,q(['bulk_import']),kernel).result.result.decision.preferred===null],
['deletion',retrieve(s3,350,q(['bulk_import']),kernel).missing.includes('licenseAvailable')],
['protected condition',retrieve(s1,250,q(['bulk_import'],{},['licenseAvailable']),kernel).result.result.decision.status==='no_unconflicted_candidate'],
['snapshot unchanged',s1.entries.length===5&&s1.revision===1],
['no memory write',!a.memoryUpdated&&!b.memoryUpdated],
['no production',!a.productionApproved&&a.actions.length===0&&a.requiresLiveSourceCheck&&a.requiresIndependentReview],
['no unrelated values',Object.keys(a.result.result.conditionalScenario.assumptions).join(',')==='licenseAvailable'&&Object.keys(a.result.result.decision.assumptions).join(',')==='licenseAvailable']];
for(const [n,ok] of checks)test(n,()=>assert.ok(ok));
for(const [n,fn] of [['cross scope',()=>createAssociativeMemory(model,GOALS,other)(s1,250,q(['bulk_import']),kernel)],['unknown goal',()=>retrieve(s1,250,q(['bad']),kernel)],['duplicate goals',()=>retrieve(s1,250,q(['bulk_import','bulk_import']),kernel)],['unknown key',()=>retrieve(s1,250,q(['bulk_import'],{salary:true}),kernel)],['invalid type',()=>retrieve(s1,250,q(['bulk_import'],{licenseAvailable:'false'}),kernel)],['unrelated protected',()=>retrieve(s1,250,q(['bulk_import'],{},['openShift']),kernel)],['missing protected',()=>retrieve(s0,250,q(['bulk_import'],{},['licenseAvailable']),kernel)],['unsafe kernel',()=>retrieve(s1,250,q(['bulk_import']),r=>({...kernel(r),productionApproved:true}))],['invalid model',()=>createAssociativeMemory({...model,productionApproved:true},GOALS,memory)],['invalid order',()=>createAssociativeMemory({...model,edges:[...model.edges].reverse()},GOALS,memory)]])test(n,()=>assert.throws(fn));
