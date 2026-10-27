import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceCase} from '../lib/detroid/f1-reference-case.ts';
import {referenceEditorialPacket} from '../lib/detroid/f1-reference-editorial.ts';
import {replayF1} from '../lib/detroid/f1-professional-simulation.ts';
import {validateF1EditorialPacket,blindF1EditorialSample,compareF1EditorialJudgments} from '../lib/detroid/f1-editorial-validation.ts';

function source(p,sample){return replayF1(referenceCase(p.difficulty),sample.attempt).state.events[sample.targetSequence-1];}
const judgment=(p,reviewerId,sampleId,outcome='supported',patch={})=>({requestId:reviewerId+'-'+sampleId,packetId:p.id,packetVersion:p.packetVersion,reviewerId,sampleId,outcome,comment:'Juicio sintético de transporte para verificar el contrato, no una revisión profesional.',supersedes:null,...patch});

test('both candidate packets have 20 complete mechanically valid fixtures covering all eight criteria',()=>{
 for(const difficulty of ['standard','constrained']){
  const c=referenceCase(difficulty),p=referenceEditorialPacket(difficulty);validateF1EditorialPacket(c,p);
  assert.equal(p.samples.length,20);assert.equal(p.kind,'editorial_fixture_packet');
  assert.equal(new Set(p.samples.map(s=>s.criterion)).size,8);
  assert.ok(p.samples.every(s=>replayF1(c,s.attempt).state.finished));
  const overview=compareF1EditorialJudgments(c,p,[]);
  assert.deepEqual(overview.agreement,{pairedSamples:0,agreedSamples:0,disputedSamples:0,awaitingSamples:20,totalSamples:20});
  assert.equal(overview.coverage.covered,8);assert.equal(overview.coverage.total,8);assert.equal(overview.publicationReady,false);
  const subset=compareF1EditorialJudgments(c,{...p,samples:p.samples.slice(0,1)},[]);
  assert.equal(subset.coverage.covered,1);assert.equal(subset.coverage.total,8);assert.equal(subset.publicationReady,false);
 }
});
test('economic alternatives and same-option reasoning contrasts are editorial proposals rather than answer keys',()=>{
 const p=referenceEditorialPacket();
 const economics=p.samples.filter(s=>source(p,s).node==='economics');
 assert.equal(new Set(economics.filter(s=>s.candidate.outcome==='supported').map(s=>source(p,s).choice)).size,3);
 for(const node of ['economics','forecast']){
  const samples=p.samples.filter(s=>source(p,s).node===node),weak=samples.find(s=>s.candidate.outcome==='needs_revision');
  const alternative=samples.find(s=>s.candidate.outcome==='supported'&&source(p,s).choice===source(p,weak).choice);
  assert.ok(alternative);assert.notEqual(source(p,weak).reason,source(p,alternative).reason);
 }
});
test('blind review shows only the decision-time state and conceals candidate, future, confidence, assistance and request IDs',()=>{
 const c=referenceCase(),p=referenceEditorialPacket(),sample=p.samples.find(s=>source(p,s).node==='economics');
 sample.focus='PRIVATE_FOCUS';sample.candidate.comment='PRIVATE_CANDIDATE';
 const blind=blindF1EditorialSample(c,p,sample.id),r=replayF1(c,sample.attempt),event=r.state.events[sample.targetSequence-1];
 assert.equal(blind.node,'economics');assert.deepEqual(blind.metricsBefore,event.before);assert.equal(blind.history.length,sample.targetSequence-1);
 assert.ok(!blind.knownInformation.some(i=>i.id==='pilot'));assert.equal(blind.criterion.id,sample.criterion);
 const wire=JSON.stringify(blind);
 for(const hidden of ['PRIVATE_FOCUS','PRIVATE_CANDIDATE','"candidate"','"confidence"','"assistance"','"requestId"','"observedEffects"','"finished"'])assert.ok(!wire.includes(hidden),hidden);
 const changed=structuredClone(p);
 for(const action of changed.samples.find(s=>s.id===sample.id).attempt.actions)if(action.kind==='decide'){action.command.confidence=100;action.command.assistance='guided';}
 assert.deepEqual(blindF1EditorialSample(c,changed,sample.id),blind);
});
test('recovery fixture retains the original promise and observed impact before asking for editorial judgment',()=>{
 const c=referenceCase(),p=referenceEditorialPacket(),sample=p.samples.find(s=>source(p,s).node==='review'&&source(p,s).choice==='recover');
 const blind=blindF1EditorialSample(c,p,sample.id);
 assert.equal(blind.history[0].choice,'promise');assert.equal(blind.node,'review');
 assert.ok(blind.metricsBefore.capacity<blind.history[0].before.capacity);
 assert.equal(blind.history.length,2);assert.equal(blind.synthetic,true);
});
test('reviewer comparison separates missing reviews, disagreement and agreement without a majority winner',()=>{
 const c=referenceCase(),p=referenceEditorialPacket(),id=p.samples[0].id;
 const first=judgment(p,'reviewer-a',id),second=judgment(p,'reviewer-b',id,'needs_revision');
 const solo=compareF1EditorialJudgments(c,p,[first]);assert.equal(solo.samples[0].agreement,'awaiting_reviews');
 const result=compareF1EditorialJudgments(c,p,[first,second]);assert.equal(result.samples[0].agreement,'disagreement');
 assert.deepEqual(result.agreement,{pairedSamples:1,agreedSamples:0,disputedSamples:1,awaitingSamples:19,totalSamples:20});
 const same=compareF1EditorialJudgments(c,p,[first,{...second,outcome:'supported'}]);assert.equal(same.samples[0].agreement,'agreement');
 for(const output of [result,same]){
  assert.equal(output.publicationReady,false);assert.equal(output.calibrationStatus,'pending_professional_validation');
  assert.equal(output.agreementBasis,'outcome_label_only');
  assert.equal(output.grantsValidatedCompetency,false);assert.equal(output.grantsIndependentEvidence,false);
  for(const hidden of ['winner','score','competencyLevel','validatedDifficulty'])assert.ok(!Object.hasOwn(output,hidden));
 }
});
test('judgment retries are idempotent and corrections retain the reviewer history without editing another reviewer',()=>{
 const c=referenceCase(),p=referenceEditorialPacket(),sample=p.samples[0].id;
 const a=judgment(p,'a',sample),b=judgment(p,'b',sample,'needs_revision');
 assert.deepEqual(compareF1EditorialJudgments(c,p,[a,a,b]),compareF1EditorialJudgments(c,p,[a,b]));
 const correction={...b,requestId:'correction-b',outcome:'supported',supersedes:b.requestId};
 const result=compareF1EditorialJudgments(c,p,[a,b,correction]);
 assert.equal(result.samples[0].agreement,'agreement');assert.equal(result.samples[0].reviewerCount,2);
 const revised=result.samples[0].reviews.find(r=>r.reviewerId==='b');assert.equal(revised.history.length,2);assert.equal(revised.history[0].outcome,'needs_revision');
 assert.throws(()=>compareF1EditorialJudgments(c,p,[a,b,{...correction,supersedes:a.requestId}]),/F1_REVIEW_CONFLICT/);
 assert.throws(()=>compareF1EditorialJudgments(c,p,[a,{...a,comment:'Cambio el juicio bajo la misma clave.'}]),/IDEMPOTENCY_CONFLICT/);
 assert.throws(()=>compareF1EditorialJudgments(c,p,[a,{...a,requestId:'duplicate-without-correction'}]),/F1_REVIEW_CONFLICT/);
});
test('unanimous synthetic reviews and agreement with candidates never certify the rubric',()=>{
 const c=referenceCase(),p=referenceEditorialPacket();
 const logs=p.samples.flatMap(s=>['a','b'].map(r=>judgment(p,r,s.id,s.candidate.outcome)));
 const result=compareF1EditorialJudgments(c,p,logs);
 assert.equal(result.agreement.pairedSamples,20);assert.equal(result.agreement.agreedSamples,20);
 assert.equal(result.publicationReady,false);assert.equal(result.calibrationStatus,'pending_professional_validation');
 assert.ok(!Object.hasOwn(result,'accuracy'));assert.ok(!Object.hasOwn(result,'calibrated'));
});
test('packet, rubric and sample version boundaries reject mixing unrelated review sources',()=>{
 const c=referenceCase(),p=referenceEditorialPacket(),log=judgment(p,'a',p.samples[0].id);
 for(const patch of [{packetId:'other'},{packetVersion:2}])assert.throws(()=>compareF1EditorialJudgments(c,p,[{...log,...patch}]),/F1_EDITORIAL_VERSION_MISMATCH/);
 for(const patch of [{scenarioVersion:3},{rubricVersion:'new'},{difficulty:'constrained'}])assert.throws(()=>validateF1EditorialPacket(c,{...p,...patch}),/F1_EDITORIAL_VERSION_MISMATCH/);
 assert.throws(()=>compareF1EditorialJudgments(c,p,[{...log,sampleId:'missing'}]),/F1_EDITORIAL_SAMPLE_NOT_FOUND/);
 assert.throws(()=>blindF1EditorialSample(c,p,'missing'),/F1_EDITORIAL_SAMPLE_NOT_FOUND/);
});
test('invalid or incomplete samples and unsupported reviewer data fail with bounded domain errors',()=>{
 const c=referenceCase(),p=referenceEditorialPacket();
 const mutations=[p=>p.samples[0].targetSequence=999,p=>p.samples[0].criterion='missing',p=>p.samples[0].attempt.actions=[],p=>p.samples.push(structuredClone(p.samples[0])),p=>p.samples[0].candidate.outcome='gold',p=>p.questions=[],p=>p.packetVersion=0];
 for(const mutate of mutations){const copy=structuredClone(p);mutate(copy);assert.throws(()=>validateF1EditorialPacket(c,copy),/F1_EDITORIAL_|INVALID_F1_EDITORIAL_|ATTEMPT_NOT_FINISHED/);}
 const log=judgment(p,'a',p.samples[0].id);
 for(const bad of [null,{...log,outcome:'5'},{...log,reviewerId:'__proto__'},{...log,comment:''}])assert.throws(()=>compareF1EditorialJudgments(c,p,[bad]),/INVALID_F1_EDITORIAL_JUDGMENT/);
 assert.throws(()=>compareF1EditorialJudgments(c,p,Array(1025).fill(log)),/INVALID_F1_EDITORIAL_JUDGMENTS/);
 assert.throws(()=>compareF1EditorialJudgments(c,p,Array.from({length:17},(_,i)=>judgment(p,'r'+i,p.samples[0].id))),/F1_EDITORIAL_REVIEWER_LIMIT/);
});
test('editorial results, packets and blind projections never mutate cases, earlier judgments or future factory outputs',()=>{
 const c=referenceCase(),p=referenceEditorialPacket(),logs=[judgment(p,'a',p.samples[0].id)];
 const before=JSON.stringify({c,p,logs});
 const blind=blindF1EditorialSample(c,p,p.samples[0].id);blind.criterion.instruction='Changed';blind.decision.reasoning.usedInformation.push('missing');
 const result=compareF1EditorialJudgments(c,p,logs);result.samples[0].reviews[0].history[0].comment='Changed';
 assert.equal(JSON.stringify({c,p,logs}),before);
 p.samples[0].candidate.comment='Changed';assert.notEqual(referenceEditorialPacket().samples[0].candidate.comment,'Changed');
});
