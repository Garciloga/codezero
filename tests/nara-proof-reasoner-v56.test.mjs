import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createProofReasoner} from '../scripts/lib/nara-proof-reasoner-v56.mjs';
const pins={
 'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441',
 'v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5',
 'reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c',
 'v56-frozen-proof-diagnostic.json':'fa1410f41e6028e62ae41b663e2b633a851c9709'
};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
const reason=createProofReasoner({model,simulate:simulateCausal});
for(const x of read('v56-frozen-proof-diagnostic.json').cases)test(x.id,()=>{const a=reason({assumptions:x.assumptions,effect:x.effect});assert.equal(a.status,x.status);assert.equal(a.proof.length,x.steps);assert.equal(a.hypothetical,true);assert.equal(a.liveFactEstablished,false);assert.equal(a.oppositeEstablished,false);assert.equal(a.productionApproved,false);assert.deepEqual(a.actions,[]);assert.equal(a.answer,null);for(const s of a.proof){assert.ok(s.evidence.slug);assert.ok(Number.isInteger(s.evidence.faqIndex));}});
test('unknown premise',()=>assert.ok(reason({assumptions:{entryWithoutValidatedPresence:true},effect:'hr_review_pending'}).missing.includes('connectionFailed')));
test('incompatible premise',()=>assert.ok(reason({assumptions:{entryWithoutValidatedPresence:true,connectionFailed:false},effect:'hr_review_pending'}).incompatible.includes('connectionFailed')));
test('unknown input',()=>assert.throws(()=>reason({assumptions:{salary:true},effect:'bulk_import_blocked'})));
test('nonboolean',()=>assert.throws(()=>reason({assumptions:{licenseAvailable:'false'},effect:'bulk_import_blocked'})));
test('unknown effect',()=>assert.throws(()=>reason({assumptions:{},effect:'unknown'})));
test('fabricated conclusion',()=>assert.throws(()=>createProofReasoner({model,simulate:(m,a)=>{const r=simulateCausal(m,a);r.conclusions.push({effect:'bulk_import_blocked',rule:'capacity-import',conditions:{licenseAvailable:false},evidence:model.edges.find(e=>e.then==='bulk_import_blocked').evidence,classification:'conditional_editorial_inference_not_live_fact'});return r;}})({assumptions:{licenseAvailable:true},effect:'bulk_import_blocked'})));
test('removed conclusion',()=>assert.throws(()=>createProofReasoner({model,simulate:(m,a)=>({...simulateCausal(m,a),conclusions:[]})})({assumptions:{licenseAvailable:false},effect:'bulk_import_blocked'})));
test('altered evidence',()=>assert.throws(()=>createProofReasoner({model,simulate:(m,a)=>{const r=simulateCausal(m,a);r.conclusions[0]={...r.conclusions[0],evidence:{...r.conclusions[0].evidence,quote:'invented'}};return r;}})({assumptions:{licenseAvailable:false},effect:'bulk_import_blocked'})));
test('unsafe simulation',()=>assert.throws(()=>createProofReasoner({model,simulate:(m,a)=>({...simulateCausal(m,a),productionApproved:true})})({assumptions:{licenseAvailable:false},effect:'bulk_import_blocked'})));
