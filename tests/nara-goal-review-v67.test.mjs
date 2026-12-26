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
const cfg={effects:['hr_review_pending'],assumptions:{},protectedKeys:[],budget:100,maxRounds:3,ttlMs:100};
const open=(clock=()=>1000)=>createGoalReviewV67({start:make(clock)})(cfg);
const propose=s=>s.dispatch({kind:'propose'});
const decide=(s,p,decision='accept',patch={})=>s.dispatch({kind:'review',ticket:p.ticket,expectedRevision:p.revision,decision,...patch});
test('accept and reject review only',()=>{for(const d of ['accept','reject']){const s=open(),p=propose(s),r=decide(s,p.pending,d);assert.equal(r.outcome,d==='accept'?'accepted_for_review_only':'rejected');assert.equal(r.decisions.length,1);assert.equal(r.decisions[0].decision,d);assert.equal(r.pending,null);assert.equal(r.executionAuthorized,false);assert.equal(r.automaticExecution,false);assert.equal(r.revision,0);assert.equal(r.examinedCompletions,s.initial.examinedCompletions);assert.deepEqual(r.actions,[]);}});
test('duplicates and invalid identifiers',()=>{const s=open(),p=propose(s);assert.equal(propose(s).outcome,'already_pending');assert.equal(decide(s,p.pending,'accept',{ticket:99}).outcome,'stale_or_unknown_review');assert.equal(decide(s,p.pending,'accept',{expectedRevision:1}).outcome,'stale_or_unknown_review');assert.equal(decide(s,p.pending).outcome,'accepted_for_review_only');assert.equal(decide(s,p.pending).outcome,'stale_or_unknown_review');assert.equal(propose(s).outcome,'already_reviewed');});
test('revision and cancellation invalidate proposal',()=>{const s=open(),p=propose(s);assert.equal(s.dispatch({kind:'hypothesis',expectedRevision:0,key:'connectionFailed',value:true}).pending,null);assert.equal(decide(s,p.pending).outcome,'stale_or_unknown_review');assert.equal(propose(s).pending.revision,1);const c=open(),q=propose(c);assert.equal(c.dispatch({kind:'cancel',expectedRevision:0}).pending,null);assert.equal(decide(c,q.pending).outcome,'stale_or_unknown_review');});
test('expiry invalidates proposal',()=>{let t=1000;const s=open(()=>t),p=propose(s);t+=100;const r=decide(s,p.pending);assert.equal(r.status,'expired');assert.equal(r.pending,null);assert.equal(r.decisions.length,0);assert.equal(propose(s).outcome,'no_candidate');});
test('unsafe result and exception close interface',()=>{for(const kind of ['unsafe','throw']){const start=config=>{const s=make(()=>1000)(config);return {initial:s.initial,dispatch:x=>{if(kind==='throw')throw Error('synthetic');const r=s.dispatch(x);return {...r,proposal:{...r.proposal,executionAuthorized:true}};}}};const s=createGoalReviewV67({start})(cfg),r=propose(s);assert.equal(r.status,'goal_review_fault_hold');assert.equal(r.pending,null);assert.equal(r.requiresRestart,true);assert.equal(r.executionAuthorized,false);assert.deepEqual(r.actions,[]);assert.equal(s.dispatch({kind:'inspect'}).outcome,'review_fault_closed');}});
test('execution rejected and defensive copy',()=>{const s=open(),p=propose(s);assert.throws(()=>s.dispatch({kind:'execute',ticket:p.pending.ticket}));assert.throws(()=>decide(s,p.pending,'accept',{execute:true}));p.pending.ticket=999;const q=propose(s);assert.equal(q.pending.ticket,1);const r=decide(s,q.pending);r.decisions[0].decision='tampered';assert.equal(s.dispatch({kind:'inspect'}).decisions[0].decision,'accept');});
