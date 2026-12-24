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
import {createSupervisedInquiry} from '../scripts/lib/nara-supervised-inquiry-v64.mjs';
import {evaluateCognitiveStage} from '../scripts/lib/nara-cognitive-evaluation-v65.mjs';
const pins={'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441','v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5','reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c','v65-frozen-evaluation.json':'91ec9c64452a43dccc73c5452baf1592ffd7826a'};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
const explain=createProofReasoner({model,simulate:simulateCausal}),compare=createHypothesisComparator({model,explain}),uncertainty=createUncertaintyReasoner({model,explain,compare}),inquire=createInquiryReasoner({model,uncertainty}),review=createIntegratedReasoner({model,explain,compare,uncertainty,inquire});
const base=clock=>createSupervisedInquiry({start:createCoordinatedInquiry({model,integrated:review,createConsistentInquiry,clock})}),bank=read('v65-frozen-evaluation.json');

import {createInitiativeV66} from '../scripts/lib/nara-initiative-v66.mjs';
const make=clock=>createInitiativeV66({start:base(clock)});

import {createGoalReviewV67} from '../scripts/lib/nara-goal-review-v67.mjs';

import {createReviewPlannerV68} from '../scripts/lib/nara-review-planner-v68.mjs';

import {createPlanEvaluatorV69} from '../scripts/lib/nara-plan-evaluator-v69.mjs';
const cfg={effects:['hr_review_pending'],assumptions:{},protectedKeys:[],budget:100,maxRounds:3,ttlMs:100};
const makePlanner=clock=>createReviewPlannerV68({start:createGoalReviewV67({start:make(clock)})});
const open=(clock=()=>1000)=>createPlanEvaluatorV69({start:makePlanner(clock)})(cfg);
const propose=s=>s.dispatch({kind:'propose'}).pending;
const accept=(s,p)=>s.dispatch({kind:'review',ticket:p.ticket,expectedRevision:p.revision,decision:'accept'});
const plan=(s,p)=>s.dispatch({kind:'plan',ticket:p.ticket,expectedRevision:p.revision,maxTasks:3});
const setup=s=>{const p=propose(s);accept(s,p);return {p,e:plan(s,p).evaluation};};
const check=(s,e,patch={})=>s.dispatch({kind:'evaluate',planId:e.planId,candidate:e.candidate,...patch});
function safe(r){assert.equal(r.productionApproved,false);assert.equal(r.executionAuthorized,false);assert.equal(r.planExecuted,false);assert.equal(r.liveFactEstablished,false);assert.deepEqual(r.actions,[]);}
test('valid and duplicate evaluation',()=>{const s=open(),{e}=setup(s),r=check(s,e);safe(r);assert.equal(r.evaluationOutcome,'structural_review_passed');assert.equal(r.evaluation.taskCount,3);assert.equal(r.evaluation.executionAuthorized,false);assert.equal(check(s,e).evaluationOutcome,'stale_or_unknown_plan');});
test('unaccepted and wrong plan id',()=>{const s=open(),p=propose(s);assert.equal(plan(s,p).evaluationOutcome,'plan_unavailable');accept(s,p);const e=plan(s,p).evaluation;assert.equal(check(s,e,{planId:99}).evaluationOutcome,'stale_or_unknown_plan');});
const mutations=[
 [c=>c.tasks[2].dependsOn=[1],'task_order_or_dependencies'],
 [c=>c.tasks[0].dependsOn=[3],'task_order_or_dependencies'],
 [c=>c.tasks[1].code='invented','task_catalog'],
 [c=>c.tasks[1].priority=99,'task_order_or_dependencies'],
 [c=>c.tasks.push({...c.tasks[2],id:4}),'task_count'],
 [c=>c.tasks[0].executionAuthorized=true,'task_authority'],
 [c=>c.requirements.pop(),'requirements'],
 [c=>c.goalId='review_budget_limit','goal_scope'],
 [c=>c.revision=1,'review_binding'],
 [c=>c.execute=true,'plan_schema']
];
for(const [i,[mutate,issue]] of mutations.entries())test('mutation '+i+' '+issue,()=>{const s=open(),{e}=setup(s),c=JSON.parse(JSON.stringify(e.candidate));mutate(c);const r=check(s,e,{candidate:c});safe(r);assert.equal(r.evaluationOutcome,'candidate_rejected');assert.equal(r.evaluation,null);assert.ok(r.issues.includes(issue));assert.ok(r.issues.includes('snapshot_mismatch'));assert.equal(check(s,e).evaluationOutcome,'structural_review_passed');});
test('advanced revision, cancellation and expiry',()=>{const s=open(),{e}=setup(s);s.dispatch({kind:'hypothesis',expectedRevision:0,key:'connectionFailed',value:true});assert.equal(check(s,e).evaluationOutcome,'stale_or_unknown_plan');const c=open(),q=setup(c);c.dispatch({kind:'cancel',expectedRevision:0});assert.equal(check(c,q.e).evaluationOutcome,'stale_or_unknown_plan');let t=1000;const a=open(()=>t),z=setup(a);t+=100;const r=check(a,z.e);assert.equal(r.status,'expired');assert.equal(r.evaluationOutcome,'stale_or_unknown_plan');});
test('new plan and defensive copy',()=>{const s=open(),{p,e}=setup(s);e.candidate.tasks[1].code='tampered';assert.equal(check(s,e).evaluationOutcome,'candidate_rejected');const n=plan(s,p).evaluation;assert.notEqual(n.planId,e.planId);assert.equal(n.candidate.tasks[1].code,'review_missing_premise');assert.equal(check(s,e).evaluationOutcome,'stale_or_unknown_plan');assert.equal(check(s,n).evaluationOutcome,'structural_review_passed');});
test('upstream tampering and exception',()=>{for(const kind of ['tamper','throw']){const start=config=>{const s=makePlanner(()=>1000)(config);return {initial:s.initial,dispatch:x=>{if(kind==='throw')throw Error('synthetic');const r=s.dispatch(x);if(x.kind==='plan'&&r.plan)r.plan.tasks[0].executionAuthorized=true;return r;}}};const s=createPlanEvaluatorV69({start})(cfg);let r;if(kind==='throw')r=s.dispatch({kind:'inspect'});else{const p=propose(s);accept(s,p);r=plan(s,p);}safe(r);assert.equal(r.status,'plan_evaluation_fault_hold');assert.equal(r.evaluationOutcome,'evaluation_fault_closed');}});
test('execution not supported',()=>{const s=open(),{e}=setup(s);assert.throws(()=>s.dispatch({kind:'execute',planId:e.planId}));assert.throws(()=>check(s,e,{execute:true}));assert.equal(check(s,e).evaluationOutcome,'structural_review_passed');});
