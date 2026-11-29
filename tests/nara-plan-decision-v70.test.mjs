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
const base=clock=>createSupervisedInquiry({start:createCoordinatedInquiry({model,integrated:review,createConsistentInquiry,clock})}),plan=read('v65-frozen-evaluation.json');

import {createInitiativeV66} from '../scripts/lib/nara-initiative-v66.mjs';
const make=clock=>createInitiativeV66({start:base(clock)});

import {createGoalReviewV67} from '../scripts/lib/nara-goal-review-v67.mjs';

import {createReviewPlannerV68} from '../scripts/lib/nara-review-planner-v68.mjs';

import {createPlanEvaluatorV69} from '../scripts/lib/nara-plan-evaluator-v69.mjs';

import {createPlanDecisionV70} from '../scripts/lib/nara-plan-decision-v70.mjs';
const cfg={effects:['hr_review_pending'],assumptions:{},protectedKeys:[],budget:100,maxRounds:3,ttlMs:100};
const makeEvaluator=clock=>createPlanEvaluatorV69({start:createReviewPlannerV68({start:createGoalReviewV67({start:make(clock)})})});
const open=(clock=()=>1000)=>createPlanDecisionV70({start:makeEvaluator(clock)})(cfg);
const propose=s=>s.dispatch({kind:'propose'}).pending;
const accept=(s,p)=>s.dispatch({kind:'review',ticket:p.ticket,expectedRevision:p.revision,decision:'accept'});
const plan=(s,p)=>s.dispatch({kind:'plan',ticket:p.ticket,expectedRevision:p.revision,maxTasks:3});
const check=(s,e)=>s.dispatch({kind:'evaluate',planId:e.planId,candidate:e.candidate});
const setup=s=>{const p=propose(s);accept(s,p);const e=plan(s,p).evaluation,r=check(s,e);return {p,e,t:r.reviewTicket};};
const decide=(s,t,decision='accept',reason='structure_and_scope_reviewed',patch={})=>s.dispatch({kind:'decide_plan',reviewId:t.reviewId,expectedRevision:t.revision,decision,reason,...patch});
function safe(r){assert.equal(r.productionApproved,false);assert.equal(r.executionAuthorized,false);assert.equal(r.planExecuted,false);assert.equal(r.liveFactEstablished,false);assert.deepEqual(r.actions,[]);}
test('accept and reject with reasons',()=>{for(const [d,reason,outcome] of [['accept','structure_and_scope_reviewed','accepted_for_simulated_review_only'],['reject','insufficient_evidence','plan_rejected']]){const s=open(),{t}=setup(s),r=decide(s,t,d,reason);safe(r);assert.equal(r.decisionOutcome,outcome);assert.equal(r.planDecisions.length,1);assert.equal(r.planDecisions[0].reason,reason);assert.equal(r.planDecisions[0].executionAuthorized,false);assert.equal(r.reviewTicket,null);assert.equal(r.examinedCompletions,s.initial.examinedCompletions);}});
test('no evaluation, identifiers, duplicate and invalid reason',()=>{const a=open(),p=propose(a);accept(a,p);plan(a,p);assert.equal(decide(a,{reviewId:1,revision:0}).decisionOutcome,'stale_or_unknown_decision');const s=open(),{t}=setup(s);assert.equal(decide(s,t,'accept','structure_and_scope_reviewed',{reviewId:99}).decisionOutcome,'stale_or_unknown_decision');assert.equal(decide(s,t,'accept','structure_and_scope_reviewed',{expectedRevision:1}).decisionOutcome,'stale_or_unknown_decision');assert.throws(()=>decide(s,t,'accept','insufficient_evidence'));assert.equal(decide(s,t).decisionOutcome,'accepted_for_simulated_review_only');assert.equal(decide(s,t).decisionOutcome,'stale_or_unknown_decision');});
test('revision, expiry and cancellation invalidate',()=>{const s=open(),{t}=setup(s);s.dispatch({kind:'hypothesis',expectedRevision:0,key:'connectionFailed',value:true});assert.equal(decide(s,t).decisionOutcome,'stale_or_unknown_decision');let now=1000;const a=open(()=>now),z=setup(a);now+=100;const r=decide(a,z.t);assert.equal(r.status,'expired');assert.equal(r.reviewTicket,null);assert.equal(r.planDecisions.length,0);const b=open(),c=setup(b);b.dispatch({kind:'cancel',expectedRevision:0});assert.equal(decide(b,c.t).decisionOutcome,'stale_or_unknown_decision');});
test('replacement plan and same goal reissue',()=>{const s=open(),{p,t}=setup(s),e=plan(s,p).evaluation;assert.equal(decide(s,t).decisionOutcome,'stale_or_unknown_decision');const r=check(s,e);assert.equal(r.decisionOutcome,'awaiting_plan_decision');decide(s,r.reviewTicket);assert.equal(check(s,plan(s,p).evaluation).decisionOutcome,'goal_already_decided');assert.equal(s.dispatch({kind:'inspect'}).planDecisions.length,1);});
test('unsafe evaluation, forged evaluation and exception',()=>{for(const kind of ['unsafe','forged','throw']){const start=config=>{const s=makeEvaluator(()=>1000)(config);return {initial:s.initial,dispatch:x=>{if(kind==='throw')throw Error('synthetic');const r=s.dispatch(x);if(x.kind==='evaluate'&&kind==='unsafe'&&r.evaluation)r.evaluation.executionAuthorized=true;if(x.kind==='evaluate'&&kind==='forged')return {...r,evaluationOutcome:'structural_review_passed',evaluation:{planId:99,goalId:'review_missing_premise',revision:0,taskCount:3,status:'structurally_valid_review_only',executionAuthorized:false,requiresHumanReview:true}};return r;}}};const s=createPlanDecisionV70({start})(cfg);let r;if(kind==='throw')r=s.dispatch({kind:'inspect'});else if(kind==='forged')r=check(s,{planId:99,candidate:{}});else{const p=propose(s);accept(s,p);r=check(s,plan(s,p).evaluation);}safe(r);assert.equal(r.status,'plan_decision_fault_hold');assert.equal(r.reviewTicket,null);}});
test('execution rejected and defensive copy',()=>{const s=open(),{t}=setup(s),original={...t};assert.throws(()=>s.dispatch({kind:'execute',reviewId:t.reviewId}));assert.throws(()=>decide(s,t,'accept','structure_and_scope_reviewed',{execute:true}));t.reviewId=99;t.options.push('execute');const r=decide(s,original);assert.equal(r.decisionOutcome,'accepted_for_simulated_review_only');r.planDecisions[0].decision='tampered';assert.equal(s.dispatch({kind:'inspect'}).planDecisions[0].decision,'accept');});
