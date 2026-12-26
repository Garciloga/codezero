import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createProofReasoner} from '../scripts/lib/nara-proof-reasoner-v56.mjs';
import {createHypothesisComparator} from '../scripts/lib/nara-hypothesis-comparator-v57.mjs';
import {createUncertaintyReasoner} from '../scripts/lib/nara-uncertainty-v58.mjs';
import {createInquiryReasoner} from '../scripts/lib/nara-inquiry-v59.mjs';
const pins={'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441','v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5','reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c','v59-frozen-inquiry.json':'b9e9e167be5f376947f9f24062e82414fd4124db'};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
const explain=createProofReasoner({model,simulate:simulateCausal}),compare=createHypothesisComparator({model,explain}),uncertainty=createUncertaintyReasoner({model,explain,compare}),run=createInquiryReasoner({model,uncertainty}),cases=read('v59-frozen-inquiry.json').cases;
for(const c of cases)test(c.id,()=>{const before=JSON.stringify(c.request),r=run(c.request);assert.equal(r.status,c.status);assert.deepEqual(r.bestKeys,c.bestKeys);assert.equal(JSON.stringify(c.request),before);assert.ok(r.examinedCompletions<=c.request.budget);assert.ok(r.ranked.every(x=>!c.request.protectedKeys.includes(x.key)));assert.equal(r.hypothetical,true);assert.equal(r.probability,null);assert.equal(r.liveFactEstablished,false);assert.equal(r.assumptionsChanged,false);assert.equal(r.productionApproved,false);assert.equal(r.permissionDecision,null);assert.deepEqual(r.actions,[]);assert.equal(r.answer,null);if(r.question)assert.ok(r.question.startsWith('En el escenario hipotético'));if(r.status==='tied_question_candidates')assert.equal(r.question,null);if(['budget_hold','no_unresolved_effects'].includes(r.status))assert.deepEqual(r.ranked,[]);});
test('determinism',()=>assert.deepEqual(run(cases[0].request),run(cases[0].request)));
for(const [label,patch] of Object.entries({'unknown effect':{effects:['invented']},'unknown premise':{assumptions:{salary:true}},'invalid budget':{budget:2305},'unknown protected key':{protectedKeys:['salary']}}))test(label,()=>assert.throws(()=>run({...cases[0].request,...patch})));
test('unsafe upstream',()=>assert.throws(()=>createInquiryReasoner({model,uncertainty:x=>({...uncertainty(x),productionApproved:true})})(cases[0].request)));
test('inconsistent branch counts',()=>assert.throws(()=>createInquiryReasoner({model,uncertainty:x=>{const r=uncertainty(x);if(Object.hasOwn(x.assumptions,'licenseAvailable'))r.effects[0].supportedCompletions=0;return r;}})(cases[0].request)));
