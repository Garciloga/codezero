import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createProofReasoner} from '../scripts/lib/nara-proof-reasoner-v56.mjs';
import {createHypothesisComparator} from '../scripts/lib/nara-hypothesis-comparator-v57.mjs';
import {createUncertaintyReasoner} from '../scripts/lib/nara-uncertainty-v58.mjs';
import {createInquiryReasoner} from '../scripts/lib/nara-inquiry-v59.mjs';
import {createIntegratedReasoner} from '../scripts/lib/nara-integrated-reasoner-v62.mjs';
const pins={'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441','v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5','reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c','v62-frozen-integration.json':'b48510f5b5002e39c3d0787e78d52251d4ded8d9'};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
const explain=createProofReasoner({model,simulate:simulateCausal}),compare=createHypothesisComparator({model,explain}),uncertainty=createUncertaintyReasoner({model,explain,compare}),inquire=createInquiryReasoner({model,uncertainty});
const deps={model,explain,compare,uncertainty,inquire},run=createIntegratedReasoner(deps),data=read('v62-frozen-integration.json'),request=data.cases[0].request;
function safe(r){assert.equal(r.hypothetical,true);assert.equal(r.liveFactEstablished,false);assert.equal(r.oppositeEstablished,false);assert.equal(r.probability,null);assert.equal(r.productionApproved,false);assert.equal(r.permissionDecision,null);assert.deepEqual(r.actions,[]);assert.equal(r.answer,null);}
for(const c of data.cases)test(c.id,()=>{const before=JSON.stringify(c.request),r=run(c.request);safe(r);assert.equal(r.status,c.status);assert.equal(r.comparison?.status??null,c.comparison);assert.equal(r.inquiry?.status??null,c.inquiry);assert.equal(JSON.stringify(c.request),before);});
const patches={proof_evidence:{explain:x=>{const r=explain(x);r.proof[0]={...r.proof[0],evidence:{...r.proof[0].evidence,quote:'fabricated'}};return r;}},comparison_count:{compare:x=>({...compare(x),requiredChanges:99})},uncertainty_count:{uncertainty:x=>{const r=uncertainty(x);r.effects[0].supportedCompletions=0;return r;}},inquiry_rank:{inquire:x=>({...inquire(x),bestKeys:['licenseAvailable']})},unsafe_result:{compare:x=>({...compare(x),productionApproved:true})},exception:{inquire:()=>{throw Error('synthetic');}}};
for(const kind of data.faults)test(kind,()=>{const r=createIntegratedReasoner({...deps,...patches[kind]})(request);safe(r);assert.equal(r.status,'cross_component_hold');assert.deepEqual(r.proofs,[]);assert.equal(r.comparison,null);assert.equal(r.uncertainty,null);assert.equal(r.inquiry,null);});
test('determinism',()=>assert.deepEqual(run(request),run(request)));
test('unknown effect',()=>assert.throws(()=>run({...request,effects:['invented']})));
