import {replayF1,reviewF1,validateF1Case,viewF1,type F1Case,type F1Envelope,type F1Review} from './f1-professional-simulation.ts';

/** Internal synthetic fixtures, never observations of a learner or a gold standard. */
export type F1EditorialSample={
 id:string;attempt:F1Envelope;targetSequence:number;criterion:string;
 focus:string;candidate:{outcome:F1Review['outcome'];comment:string};
};
export type F1EditorialPacket={
 kind:'editorial_fixture_packet';id:string;packetVersion:number;
 scenarioId:string;scenarioVersion:number;rubricVersion:string;difficulty:string;
 questions:string[];samples:F1EditorialSample[];
};
export type F1EditorialJudgment={
 requestId:string;packetId:string;packetVersion:number;reviewerId:string;sampleId:string;outcome:F1Review['outcome'];comment:string;supersedes:string|null;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=4000;
const outcomes=['supported','needs_revision','insufficient_evidence'];
function check(ok:unknown,code:string):asserts ok{if(!ok)throw Error(code);}

export function validateF1EditorialPacket(c:F1Case,p:F1EditorialPacket){
 validateF1Case(c);
 check(p&&p.kind==='editorial_fixture_packet'&&id(p.id)&&Number.isSafeInteger(p.packetVersion)&&p.packetVersion>0,'INVALID_F1_EDITORIAL_PACKET');
 check(p.scenarioId===c.scenario.id&&p.scenarioVersion===c.scenario.version&&p.rubricVersion===c.rubricVersion&&p.difficulty===c.difficulty,'F1_EDITORIAL_VERSION_MISMATCH');
 check(Array.isArray(p.questions)&&p.questions.length>0&&p.questions.length<=20&&p.questions.every(text),'INVALID_F1_EDITORIAL_QUESTIONS');
 check(Array.isArray(p.samples)&&p.samples.length>0&&p.samples.length<=48&&p.samples.every(s=>s&&id(s.id))&&new Set(p.samples.map(s=>s.id)).size===p.samples.length,'INVALID_F1_EDITORIAL_SAMPLES');
 for(const sample of p.samples){
  check(Number.isSafeInteger(sample.targetSequence)&&sample.targetSequence>0&&id(sample.criterion)&&text(sample.focus)&&sample.candidate&&outcomes.includes(sample.candidate.outcome)&&text(sample.candidate.comment),'INVALID_F1_EDITORIAL_SAMPLE');
  const replay=replayF1(c,sample.attempt);
  check(replay.state.finished,'ATTEMPT_NOT_FINISHED');
  const event=replay.state.events[sample.targetSequence-1];
  check(event&&c.rubric.find(r=>r.node===event.node)?.criteria.some(k=>k.id===sample.criterion),'F1_EDITORIAL_SOURCE_MISMATCH');
 }
}

/** Ex-ante review view: no suggested verdict, self-confidence, help, future
 * events or outcomes. This is for editorial reviewers, not the participant UI.
 */
export function blindF1EditorialSample(c:F1Case,p:F1EditorialPacket,sampleId:string){
 validateF1EditorialPacket(c,p);
 const sample=p.samples.find(s=>s.id===sampleId);check(sample,'F1_EDITORIAL_SAMPLE_NOT_FOUND');
 const replay=replayF1(c,sample.attempt),event=replay.state.events[sample.targetSequence-1];
 const index=sample.attempt.actions.findIndex(a=>a.kind==='decide'&&a.command.requestId===event.requestId);
 const prefix={...sample.attempt,actions:sample.attempt.actions.slice(0,index)};
 const before=replayF1(c,prefix),known=viewF1(c,prefix);
 const criterion=c.rubric.find(r=>r.node===event.node)!.criteria.find(k=>k.id===sample.criterion)!;
 const reasoning=replay.timeline.find(t=>t.decisionSequence===sample.targetSequence)!.reasoning!;
 return {kind:'blind_editorial_sample' as const,packetId:p.id,packetVersion:p.packetVersion,sampleId:sample.id,
  scenario:c.scenario.id,version:c.scenario.version,rubricVersion:c.rubricVersion,
  context:known.context,objectives:[...known.objectives],node:known.node,title:known.title,
  metricsBefore:{...known.metrics},resourcesBefore:{...known.resources},knownInformation:structuredClone(known.information),
  consultableInformation:structuredClone(known.consultable),choices:structuredClone(known.choices),
  history:before.state.events.map(previous=>({sequence:previous.sequence,node:previous.node,choice:previous.choice,reason:previous.reason,before:{...previous.before},after:{...previous.after}})),
  decision:{choice:event.choice,reason:event.reason,reasoning:structuredClone(reasoning)},
  criterion:{id:criterion.id,instruction:criterion.instruction,competencies:[...criterion.competencies]},
  synthetic:true as const,grantsIndependentEvidence:false as const};
}

/** After service authorization: compare independent editorial judgments and
 * preserve corrections using the existing reviewF1 validator. No majority vote
 * becomes a learner score, gold standard, or editorial publication approval.
 */
export function compareF1EditorialJudgments(c:F1Case,p:F1EditorialPacket,judgments:F1EditorialJudgment[]){
 validateF1EditorialPacket(c,p);
 check(Array.isArray(judgments)&&judgments.length<=1024,'INVALID_F1_EDITORIAL_JUDGMENTS');
 const seen=new Map<string,string>(),reviewers=new Set<string>();
 const groups=new Map<string,{sample:F1EditorialSample;reviewerId:string;reviews:F1Review[]}>();
 for(const judgment of judgments){
  check(judgment&&id(judgment.requestId)&&id(judgment.reviewerId)&&id(judgment.sampleId)&&outcomes.includes(judgment.outcome)&&text(judgment.comment)&&(judgment.supersedes===null||id(judgment.supersedes)),'INVALID_F1_EDITORIAL_JUDGMENT');
  check(judgment.packetId===p.id&&judgment.packetVersion===p.packetVersion,'F1_EDITORIAL_VERSION_MISMATCH');
  const fingerprint=JSON.stringify([judgment.packetId,judgment.packetVersion,judgment.reviewerId,judgment.sampleId,judgment.outcome,judgment.comment,judgment.supersedes]);
  if(seen.has(judgment.requestId)){check(seen.get(judgment.requestId)===fingerprint,'IDEMPOTENCY_CONFLICT');continue;}
  const sample=p.samples.find(s=>s.id===judgment.sampleId);check(sample,'F1_EDITORIAL_SAMPLE_NOT_FOUND');
  reviewers.add(judgment.reviewerId);check(reviewers.size<=16,'F1_EDITORIAL_REVIEWER_LIMIT');
  const key=JSON.stringify([sample.id,judgment.reviewerId]);
  let group=groups.get(key);
  if(!group){group={sample,reviewerId:judgment.reviewerId,reviews:[]};groups.set(key,group);}
  group.reviews.push({requestId:judgment.requestId,decisionSequence:sample.targetSequence,criterion:sample.criterion,outcome:judgment.outcome,comment:judgment.comment,supersedes:judgment.supersedes});
  seen.set(judgment.requestId,fingerprint);
 }
 const reviewed=[...groups.values()].map(group=>{
  const projection=reviewF1(c,group.sample.attempt,group.reviews);
  const current=projection.criteria.find(k=>k.decisionSequence===group.sample.targetSequence&&k.criterion===group.sample.criterion)!.review!;
  return {sampleId:group.sample.id,reviewerId:group.reviewerId,current:{...current},history:structuredClone(projection.history)};
 });
 const samples=p.samples.map(sample=>{
  const reviews=reviewed.filter(r=>r.sampleId===sample.id);
  const agreement=reviews.length<2?'awaiting_reviews' as const:new Set(reviews.map(r=>r.current.outcome)).size>1?'disagreement' as const:'agreement' as const;
  return {sampleId:sample.id,criterion:sample.criterion,reviewerCount:reviews.length,agreement,reviews};
 });
 const covered=new Set(p.samples.map(sample=>{
  const event=replayF1(c,sample.attempt).state.events[sample.targetSequence-1];
  return JSON.stringify([event.node,sample.criterion]);
 }));
 const criteria=c.rubric.flatMap(r=>r.criteria.map(k=>({node:r.node,criterion:k.id,covered:covered.has(JSON.stringify([r.node,k.id]))})));
 const paired=samples.filter(s=>s.reviewerCount>=2);
 return {kind:'editorial_judgment_comparison' as const,packetId:p.id,packetVersion:p.packetVersion,
  scenario:c.scenario.id,version:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,
  samples,coverage:{criteria,covered:criteria.filter(k=>k.covered).length,total:criteria.length},
  agreementBasis:'outcome_label_only' as const,
  agreement:{pairedSamples:paired.length,agreedSamples:paired.filter(s=>s.agreement==='agreement').length,disputedSamples:paired.filter(s=>s.agreement==='disagreement').length,awaitingSamples:samples.length-paired.length,totalSamples:samples.length},
  calibrationStatus:'pending_professional_validation' as const,publicationReady:false as const,grantsValidatedCompetency:false as const,grantsIndependentEvidence:false as const};
}
export type F1BlindEditorialSample=ReturnType<typeof blindF1EditorialSample>;
export type F1EditorialComparison=ReturnType<typeof compareF1EditorialJudgments>;
