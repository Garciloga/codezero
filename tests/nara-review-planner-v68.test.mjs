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
const cfg={effects:['hr_review_pending'],assumptions:{},protectedKeys:[],budget:100,maxRounds:3,ttlMs:100};
const makeGoal=clock=>createGoalReviewV67({start:make(clock)});
const open=(patch={},clock=()=>1000)=>createReviewPlannerV68({start:makeGoal(clock)})({...cfg,...patch});
const propose=s=>s.dispatch({kind:'propose'}).pending;
const decide=(s,p,decision='accept')=>s.dispatch({kind:'review',ticket:p.ticket,expectedRevision:p.revision,decision});
const plan=(s,p,patch={})=>s.dispatch({kind:'plan',ticket:p.ticket,expectedRevision:p.revision,maxTasks:3,...patch});
const accepted=s=>{const p=propose(s);decide(s,p);return p;};
function valid(r,code){assert.equal(r.planOutcome,'plan_proposed');assert.equal(r.plan.tasks.length,3);assert.equal(r.plan.tasks[1].code,code);assert.equal(r.plan.feasibility,'structural_only_not_operational');assert.equal(r.plan.executionAuthorized,false);assert.equal(r.executionAuthorized,false);assert.equal(r.planExecuted,false);assert.deepEqual(r.actions,[]);r.plan.tasks.forEach((t,i)=>{assert.equal(t.id,i+1);assert.equal(t.priority,i+1);assert.deepEqual(t.dependsOn,i?[i]:[]);assert.equal(t.executionAuthorized,false);assert.equal(t.status,'proposed_for_human_review');});}
test('accepted goal and defensive copy',()=>{const s=open(),p=accepted(s),r=plan(s,p);valid(r,'review_missing_premise');assert.equal(r.examinedCompletions,s.initial.examinedCompletions);r.plan.tasks[1].code='tampered';valid(plan(s,p),'review_missing_premise');});
test('unreviewed and rejected goals',()=>{const s=open(),p=propose(s);assert.equal(plan(s,p).planOutcome,'no_current_accepted_goal');decide(s,p,'reject');assert.equal(plan(s,p).planOutcome,'no_current_accepted_goal');});
test('wrong identifiers and task limit',()=>{const s=open(),p=accepted(s);assert.equal(plan(s,p,{ticket:99}).planOutcome,'no_current_accepted_goal');assert.equal(plan(s,p,{expectedRevision:1}).planOutcome,'no_current_accepted_goal');assert.equal(plan(s,p,{maxTasks:2}).planOutcome,'task_limit_hold');});
test('advanced revision and cancellation',()=>{const s=open(),p=accepted(s);s.dispatch({kind:'hypothesis',expectedRevision:0,key:'connectionFailed',value:true});assert.equal(plan(s,p).planOutcome,'no_current_accepted_goal');const c=open(),q=accepted(c);c.dispatch({kind:'cancel',expectedRevision:0});assert.equal(plan(c,q).planOutcome,'session_unavailable');});
test('expiry',()=>{let t=1000;const s=open({},()=>t),p=accepted(s);t+=100;const r=plan(s,p);assert.equal(r.status,'expired');assert.equal(r.planOutcome,'session_unavailable');assert.equal(r.plan,null);});
test('protected, budget, resolved and round boundaries',()=>{const a=open({protectedKeys:['connectionFailed','entryWithoutValidatedPresence']});valid(plan(a,accepted(a)),'review_protection_boundary');const b=open({budget:11});valid(plan(b,accepted(b)),'review_resource_boundary');const c=open();c.dispatch({kind:'hypothesis',expectedRevision:0,key:'connectionFailed',value:false});valid(plan(c,accepted(c)),'review_conditional_evidence');const d=open({maxRounds:1});d.dispatch({kind:'hypothesis',expectedRevision:0,key:'connectionFailed',value:true});valid(plan(d,accepted(d)),'review_round_boundary');});
test('unsafe and forged decisions',()=>{for(const kind of ['unsafe','forged']){const start=config=>{const s=makeGoal(()=>1000)(config);return {initial:s.initial,dispatch:x=>{const r=s.dispatch(x);if(kind==='unsafe'&&x.kind==='review')return {...r,executionAuthorized:true};if(kind==='forged'&&x.kind==='inspect')return {...r,decisions:[{ticket:99,revision:0,goalId:'review_missing_premise',decision:'accept'}]};return r;}}};const s=createReviewPlannerV68({start})(cfg),r=kind==='unsafe'?decide(s,propose(s)):plan(s,{ticket:99,revision:0});assert.equal(r.status,'planner_fault_hold');assert.equal(r.plan,null);assert.equal(r.executionAuthorized,false);assert.deepEqual(r.actions,[]);}});
test('execution not supported',()=>{const s=open(),p=accepted(s);assert.throws(()=>s.dispatch({kind:'execute',ticket:p.ticket}));assert.throws(()=>plan(s,p,{execute:true}));valid(plan(s,p),'review_missing_premise');});
