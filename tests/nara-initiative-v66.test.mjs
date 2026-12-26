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
test('V66 regression',()=>{const r=evaluateCognitiveStage({model,review,start:make(()=>1000),plan});assert.equal(r.metrics.partialMatched,174);assert.equal(r.metrics.sessionsMatched,62);assert.equal(r.metrics.rounds,112);});
test('fresh audit and expired proposal',()=>{let t=1000;const s=make(()=>t)({effects:['hr_review_pending'],assumptions:{},protectedKeys:[],budget:100,maxRounds:3,ttlMs:100});t+=100;assert.equal(s.dispatch({kind:'audit'}).status,'expired');assert.equal(s.dispatch({kind:'propose'}).proposal,null);});
test('proposal requires review and cannot execute',()=>{const s=make(()=>1000)({effects:['hr_review_pending'],assumptions:{},protectedKeys:[],budget:100,maxRounds:3,ttlMs:100});const p=s.dispatch({kind:'propose'});assert.equal(p.proposal.id,'review_missing_premise');assert.equal(p.proposal.executionAuthorized,false);assert.equal(p.automaticExecution,false);assert.throws(()=>s.dispatch({kind:'propose',execute:true}));});
