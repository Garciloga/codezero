import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {RELATIONS,buildCausalModel,simulateCausal} from '../scripts/lib/nara-causal-v21.mjs';
import {createProofReasoner} from '../scripts/lib/nara-proof-reasoner-v56.mjs';
import {createHypothesisComparator} from '../scripts/lib/nara-hypothesis-comparator-v57.mjs';
import {createUncertaintyReasoner} from '../scripts/lib/nara-uncertainty-v58.mjs';
import {createInquiryReasoner} from '../scripts/lib/nara-inquiry-v59.mjs';
import {createAdaptiveInquiry} from '../scripts/lib/nara-adaptive-inquiry-v60.mjs';
const pins={'answers-v11-candidate.json':'be1996bfddaa753f1ed05fd1c021439f42012441','v42-index-comparison.json':'92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5','reasoning-v9-candidate.json':'2e48ba603c3a569dec3286589e049a132c6f144c','v60-frozen-adaptive-inquiry.json':'43dcbe1a317fa6ea870c381cf1b5d2f45bed35c3'};
function read(f){const b=readFileSync(new URL('../docs/nara/'+f,import.meta.url));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[f]);return JSON.parse(b);}
const model=buildCausalModel(RELATIONS,read('reasoning-v9-candidate.json'),read('answers-v11-candidate.json'),read('v42-index-comparison.json'),pins['answers-v11-candidate.json']);
const explain=createProofReasoner({model,simulate:simulateCausal}),compare=createHypothesisComparator({model,explain}),uncertainty=createUncertaintyReasoner({model,explain,compare}),inquire=createInquiryReasoner({model,uncertainty});
const start=createAdaptiveInquiry({model,inquire,clock:()=>1000}),cases=read('v60-frozen-adaptive-inquiry.json').cases;
function safe(r){assert.equal(r.hypothetical,true);assert.equal(r.liveFactEstablished,false);assert.equal(r.probability,null);assert.equal(r.productionApproved,false);assert.equal(r.permissionDecision,null);assert.deepEqual(r.actions,[]);assert.equal(r.answer,null);}
for(const c of cases)test(c.id,()=>{const old=JSON.stringify(c.config),s=start(c.config);let r=s.initial;safe(r);for(const reply of c.replies){const oldCost=r.examinedCompletions;r=s.dispatch({kind:'hypothesis',expectedRevision:r.revision,...reply});safe(r);assert.ok(r.examinedCompletions>=oldCost);assert.ok(r.examinedCompletions<=c.config.budget);assert.ok(r.bestKeys.every(k=>!c.config.protectedKeys.includes(k)));}assert.equal(r.status,c.status);assert.equal(r.rounds,c.rounds);assert.equal(JSON.stringify(c.config),old);});
test('invalid choice, replay, cancellation',()=>{const s=start(cases[0].config),a=s.initial;assert.equal(a.bestKeys.length,2);assert.equal(a.question,null);assert.equal(s.dispatch({kind:'hypothesis',expectedRevision:a.revision,key:'licenseAvailable',value:true}).status,'invalid_premise');const b=s.dispatch({kind:'hypothesis',expectedRevision:a.revision,key:'connectionFailed',value:true});assert.equal(b.status,'awaiting_hypothesis');assert.equal(s.dispatch({kind:'hypothesis',expectedRevision:a.revision,key:'connectionFailed',value:true}).status,'stale_or_closed');assert.equal(s.dispatch({kind:'cancel',expectedRevision:b.revision}).status,'cancelled');assert.equal(s.dispatch({kind:'hypothesis',expectedRevision:b.revision,key:'entryWithoutValidatedPresence',value:true}).status,'stale_or_closed');});
test('expiry and defensive state copy',()=>{let t=1000;const s=createAdaptiveInquiry({model,inquire,clock:()=>t})(cases[0].config);s.initial.bestKeys.length=0;assert.equal(s.dispatch({kind:'inspect'}).bestKeys.length,2);t+=300000;assert.equal(s.dispatch({kind:'inspect'}).status,'expired');});
test('nonboolean reply',()=>assert.throws(()=>start(cases[0].config).dispatch({kind:'hypothesis',expectedRevision:0,key:'connectionFailed',value:'true'})));
test('invalid config',()=>assert.throws(()=>start({...cases[0].config,maxRounds:9})));
test('unsafe upstream',()=>assert.throws(()=>createAdaptiveInquiry({model,inquire:x=>({...inquire(x),productionApproved:true}),clock:()=>1000})(cases[0].config)));
test('protected upstream suggestion',()=>assert.throws(()=>createAdaptiveInquiry({model,inquire:x=>({...inquire(x),bestKeys:['connectionFailed']}),clock:()=>1000})(cases[4].config)));
test('clock rollback',()=>{let t=1000;const s=createAdaptiveInquiry({model,inquire,clock:()=>t})(cases[0].config);t=999;assert.throws(()=>s.dispatch({kind:'inspect'}));});
