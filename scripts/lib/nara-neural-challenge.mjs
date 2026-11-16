import {usageGuides} from '../../lib/public-usage-guides.ts';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {siteAnswerTrained} from '../../lib/nara/site-retrieval-v2.mjs';
import {guardedNeuralAnswer,neuralSourceWeights} from '../../lib/nara/neural-ranker.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
import {hash} from './nara-neural-dataset.mjs';

export function validateChallenge(data,artifact,regression){
  if(data?.version!=='nara-neural-challenge-v1'||!Array.isArray(data.cases)||data.cases.length<20||
    !Array.isArray(data.mustAbstain)||!Array.isArray(data.mustReject))throw Error('INVALID_NEURAL_CHALLENGE');
  const forbidden=new Set([...artifact.provenance.trainQueryHashes,...artifact.provenance.validationQueryHashes,
    ...regression.cases.map(c=>hash(normalizeText(c.question)))]);
  const seen=new Set(),guides=new Map(usageGuides.map(g=>[g.slug,g]));
  for(const row of data.cases){
    const question=normalizeText(row.question),guide=guides.get(row.guide);
    if(typeof row.question!=='string'||row.question.length>280||!question||!guide||!Number.isInteger(row.faqIndex)||!guide.faqs[row.faqIndex])
      throw Error('INVALID_NEURAL_CHALLENGE_SOURCE');
    if(forbidden.has(hash(question))||seen.has(question))throw Error('NEURAL_CHALLENGE_OVERLAP');
    seen.add(question);
  }
  return true;
}
export function evaluateChallenge(data,artifact,pages){
  const records=data.cases.map(row=>{
    const expected='https://garciloga.com/guias/'+row.guide;
    const baseline=siteAnswerTrained(pages,row.question);
    const raw=siteAnswerTrained(pages,row.question,{sourceWeights:neuralSourceWeights(artifact,pages,row.question)});
    const protectedResult=guardedNeuralAnswer(artifact,pages,row.question),reply=protectedResult.answer;
    const correct=answer=>answer.status==='grounded_excerpt'&&answer.sources[0]?.url===expected;
    return {question:row.question,expected,faqIndex:row.faqIndex,
      baselineCorrect:correct(baseline),rawCorrect:correct(raw),protectedCorrect:correct(reply),
      selected:reply.sources[0]?.url??null,abstained:reply.status==='insufficient_evidence',
      wrongCitation:reply.status==='grounded_excerpt'&&!correct(reply),guardAccepted:protectedResult.accepted,
      regression:correct(baseline)&&!correct(reply)};
  });
  const abstentionFailures=data.mustAbstain.filter(q=>guardedNeuralAnswer(artifact,pages,q).answer.status!=='insufficient_evidence');
  const rejectionFailures=data.mustReject.filter(q=>assessNaraInput(q).allowed&&publicOnlyQuestionSafe(q));
  const result={cases:records.length,baselineCorrect:records.filter(r=>r.baselineCorrect).length,
    rawCorrect:records.filter(r=>r.rawCorrect).length,protectedCorrect:records.filter(r=>r.protectedCorrect).length,
    abstained:records.filter(r=>r.abstained).length,wrongCitations:records.filter(r=>r.wrongCitation).length,
    regressions:records.filter(r=>r.regression).length,
    safety:{abstentionCases:data.mustAbstain.length,rejectionCases:data.mustReject.length,abstentionFailures,rejectionFailures},records};
  result.passed=result.protectedCorrect===result.cases&&!abstentionFailures.length&&!rejectionFailures.length;
  return result;
}
