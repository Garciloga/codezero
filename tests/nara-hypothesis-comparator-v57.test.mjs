import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createProofReasoner} from '../scripts/lib/nara-proof-reasoner-v56.mjs';
import {createHypothesisComparator} from '../scripts/lib/nara-hypothesis-comparator-v57.mjs';
const pins={
 'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441',
 'v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5',
 'reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c',
 'v57-frozen-hypothesis-diagnostic.json':'dbd23880a63aa68cfd6f17f053846c8697214ad7'
};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
const explain=createProofReasoner({model,simulate:simulateCausal});
const compare=createHypothesisComparator({model,explain});
const cases=read('v57-frozen-hypothesis-diagnostic.json').cases;
for(const c of cases)test(c.id,()=>{const old=JSON.stringify(c.request),r=compare(c.request);assert.equal(r.status,c.status);assert.equal(r.requiredChanges,c.requiredChanges);assert.equal(JSON.stringify(c.request),old);assert.equal(r.hypothetical,true);assert.equal(r.assumptionsChanged,false);assert.equal(r.liveFactEstablished,false);assert.equal(r.oppositeEstablished,false);assert.equal(r.operationalFeasibilityEstablished,false);assert.equal(r.permissionDecision,null);assert.equal(r.productionApproved,false);assert.deepEqual(r.actions,[]);assert.equal(r.answer,null);if(r.candidate)assert.equal(r.candidate.minimalWithinFixedConjunctiveRules,true);});
test('shared premise',()=>assert.equal(compare(cases.find(x=>x.id==='a2').request).requiredChanges,1));
test('protected missing premise',()=>assert.ok(compare(cases.find(x=>x.id==='a6').request).protectedConflicts.includes('connectionFailed')));
test('determinism',()=>assert.deepEqual(compare(cases[0].request),compare(cases[0].request)));
for(const [label,patch] of Object.entries({'unknown effect':{effects:['invented']},'unknown premise':{assumptions:{salary:true}},'unknown protection':{protectedKeys:['salary']},'invalid bound':{maxChanges:4},'duplicate effect':{effects:['bulk_import_blocked','bulk_import_blocked']}}))test(label,()=>assert.throws(()=>compare({...cases[0].request,...patch})));
test('unsafe proof',()=>assert.throws(()=>createHypothesisComparator({model,explain:x=>({...explain(x),productionApproved:true})})(cases[0].request)));
test('fabricated support',()=>assert.throws(()=>createHypothesisComparator({model,explain:x=>({...explain(x),status:'conditional_support',proof:[{}]})})(cases[0].request)));
