import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createProofReasoner} from '../scripts/lib/nara-proof-reasoner-v56.mjs';
import {createHypothesisComparator} from '../scripts/lib/nara-hypothesis-comparator-v57.mjs';
import {createUncertaintyReasoner} from '../scripts/lib/nara-uncertainty-v58.mjs';
const pins={'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441','v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5','reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c','v58-frozen-uncertainty.json':'f5f142291f3c584873015a2e3a765f464a994aa3'};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
function build(model,fixture=false){const explain=createProofReasoner({model,simulate:simulateCausal}),compare=createHypothesisComparator({model,explain});return {run:createUncertaintyReasoner({model,explain,compare,fixture}),explain,compare};}
const {run,explain,compare}=build(model),data=read('v58-frozen-uncertainty.json');
for(const c of data.cases)test(c.id,()=>{const before=JSON.stringify(c.request),r=run(c.request);assert.equal(r.possibleCompletions,c.total);assert.deepEqual(r.complete?r.effects.map(x=>x.supportedCompletions):null,c.counts);assert.equal(r.joint?.allSupportedCompletions??null,c.all);assert.equal(r.joint?.anySupportedCompletions??null,c.any);assert.equal(JSON.stringify(c.request),before);assert.equal(r.probability,null);assert.equal(r.liveFactEstablished,false);assert.equal(r.oppositeEstablished,false);assert.equal(r.assumptionsChanged,false);assert.equal(r.productionApproved,false);assert.equal(r.permissionDecision,null);assert.deepEqual(r.actions,[]);assert.equal(r.answer,null);if(c.counts===null){assert.equal(r.status,'budget_hold');assert.equal(r.examined,0);}});
test('synthetic conflict separate from documentary model',()=>{const f=data.syntheticFixture,m={id:'nara-causal-preview-v21',scope:'offline_editorial_hypotheses',productionApproved:false,inputs:f.inputs,edges:f.edges},s=build(m,true),r=s.run(f.request);assert.equal(r.fixture,true);assert.deepEqual(r.effects.map(x=>x.supportedCompletions),f.expected.counts);assert.equal(r.joint.allSupportedCompletions,0);assert.equal(r.joint.anySupportedCompletions,2);assert.equal(r.conflict.requirementsConflict,true);assert.equal(r.conflict.individualPossibility,true);assert.equal(r.conflict.jointImpossibleGivenAssumptions,true);assert.ok(r.conflict.keys.includes('syntheticFlag'));const c=s.compare({effects:f.request.effects,assumptions:f.request.assumptions,protectedKeys:[],maxChanges:3});assert.equal(c.status,'conflicting_requirements');assert.equal(c.candidate,null);});
test('determinism',()=>assert.deepEqual(run(data.cases[0].request),run(data.cases[0].request)));
test('unknown effect',()=>assert.throws(()=>run({effects:['invented'],assumptions:{},budget:1})));
test('unknown premise',()=>assert.throws(()=>run({effects:['bulk_import_blocked'],assumptions:{salary:true},budget:1})));
test('invalid budget',()=>assert.throws(()=>run({effects:['bulk_import_blocked'],assumptions:{},budget:257})));
test('unsafe proof',()=>assert.throws(()=>createUncertaintyReasoner({model,explain:x=>({...explain(x),productionApproved:true}),compare})(data.cases[0].request)));
test('unsafe comparator',()=>assert.throws(()=>createUncertaintyReasoner({model,explain,compare:x=>({...compare(x),productionApproved:true})})(data.cases[0].request)));
