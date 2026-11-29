import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createProofReasoner} from '../scripts/lib/nara-proof-reasoner-v56.mjs';
import {createHypothesisComparator} from '../scripts/lib/nara-hypothesis-comparator-v57.mjs';
import {createUncertaintyReasoner} from '../scripts/lib/nara-uncertainty-v58.mjs';
import {createInquiryReasoner} from '../scripts/lib/nara-inquiry-v59.mjs';
import {createConsistentInquiry} from '../scripts/lib/nara-consistent-inquiry-v61.mjs';
import {createIntegratedReasoner} from '../scripts/lib/nara-integrated-reasoner-v62.mjs';
import {createCoordinatedInquiry} from '../scripts/lib/nara-coordinated-inquiry-v63.mjs';
const pins={'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441','v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5','reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c','v63-frozen-coordination.json':'bdfe9a22ac263f02ba88fb71ac61933893934451'};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
const explain=createProofReasoner({model,simulate:simulateCausal}),compare=createHypothesisComparator({model,explain}),uncertainty=createUncertaintyReasoner({model,explain,compare}),inquire=createInquiryReasoner({model,uncertainty}),integrated=createIntegratedReasoner({model,explain,compare,uncertainty,inquire});
const start=createCoordinatedInquiry({model,integrated,createConsistentInquiry,clock:()=>1000}),data=read('v63-frozen-coordination.json'),cfg=data.cases[0].config,reply=data.cases[0].replies[0];
const act=(s,r,x)=>s.dispatch({kind:'hypothesis',expectedRevision:r.revision,...x});
function safe(r){assert.equal(r.hypothetical,true);assert.equal(r.liveFactEstablished,false);assert.equal(r.productionApproved,false);assert.equal(r.permissionDecision,null);assert.equal(r.probability,null);assert.deepEqual(r.actions,[]);assert.equal(r.answer,null);assert.equal(r.totalComputeCostKnown,false);}
for(const c of data.cases)test(c.id,()=>{const before=JSON.stringify(c.config),s=start(c.config);let r=s.initial;safe(r);assert.equal(r.examinedCompletions+r.remainingBudget,c.config.budget);for(const x of c.replies){r=act(s,r,x);safe(r);assert.equal(r.examinedCompletions+r.remainingBudget,c.config.budget);}assert.equal(r.status,c.status);assert.equal(r.rounds,c.rounds);assert.equal(r.examinedCompletions,c.examined);assert.equal(JSON.stringify(c.config),before);});
for(const kind of data.faults)test(kind,()=>{let calls=0;const fn=x=>{const r=integrated(x);if(++calls===1)return r;if(kind==='exception')throw Error('fixture');if(kind==='cross_component_hold')return {...r,status:'cross_component_hold'};return {...r,inquiry:{...r.inquiry,examinedCompletions:x.budget+1}};};const s=createCoordinatedInquiry({model,integrated:fn,createConsistentInquiry,clock:()=>1000})(cfg),r=act(s,s.initial,reply);safe(r);assert.equal(r.status,'evaluation_fault_hold');assert.equal(r.rounds,0);assert.equal(r.examinedCompletions,20);assert.equal(r.remainingBudget,0);assert.equal(r.requiresRestart,true);assert.equal(r.unaccountedEvaluationCost,true);assert.equal(act(s,r,reply).status,'stale_or_closed');});
test('preflight prevents enumeration',()=>{let calls=0;const s=createCoordinatedInquiry({model,integrated:x=>{calls++;return integrated(x)},createConsistentInquiry,clock:()=>1000})(data.cases.find(c=>c.id==='a5').config);assert.equal(calls,0);assert.equal(s.initial.status,'budget_hold');});
test('replay and cancellation',()=>{const s=start(cfg),r=act(s,s.initial,reply);assert.equal(act(s,s.initial,reply).status,'stale_or_closed');assert.equal(s.dispatch({kind:'cancel',expectedRevision:r.revision}).status,'cancelled');});
test('determinism',()=>assert.deepEqual(start(cfg).initial,start(cfg).initial));
