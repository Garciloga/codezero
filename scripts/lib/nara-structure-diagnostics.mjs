// Known public development cases only. Annotations explain results after ranking.
import {inspectStructureEvidence,proposeStructureSupplement,validStructureArtifact} from '../../lib/nara/faq-structure-adapter.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {hash} from './nara-neural-dataset.mjs';
const empty={answer:{status:'insufficient_evidence',answer:'No encontré evidencia pública suficiente.',sources:[],generative:false},mode:'abstained'};
export function diagnoseStructureCases(artifact,pages,records,cases){
 if(!validStructureArtifact(artifact))throw Error('DIAGNOSTIC_INVALID_ARTIFACT');
 if(!Array.isArray(cases)||cases.some(c=>!assessNaraInput(c?.question).allowed||!publicOnlyQuestionSafe(c.question)))throw Error('DIAGNOSTIC_UNSAFE_CASES');
 const used=new Set([...artifact.provenance.trainQueryHashes??[],...artifact.provenance.validationQueryHashes??[]]);
 if(cases.some(c=>used.has(hash(normalizeText(c.question)))))throw Error('DIAGNOSTIC_CASE_IN_TRAINING');
 const rows=cases.map(c=>{
  const inspected=inspectStructureEvidence(artifact,pages,records,c.question);
  if(inspected.reason!=='faq_pair_evidence_ranked')throw Error('DIAGNOSTIC_SOURCE_OR_INPUT_CHANGED');
  const result=proposeStructureSupplement(artifact,pages,records,c.question,empty),top=inspected.ranking[0],runner=inspected.ranking[1];
  const category=result.answer.status==='grounded_excerpt'?'answered':!top?'no_admissible_faq':result.pairAttempt==='faq_pair_below_score'?'below_score':'ambiguous';
  const guides=[c.guide,...c.alsoAccept??[]];
  const expected=records.filter(f=>{
   const guide=f.url.split('/').pop(),indices=c.faqByGuide?.[guide]??(c.faqIndex===undefined?[]:[c.faqIndex]);
   return guides.includes(guide)&&indices.includes(f.faqIndex);
  }).map(f=>{
   const rank=inspected.ranking.findIndex(r=>r.url===f.url&&r.faqIndex===f.faqIndex);
   return {url:f.url,faqIndex:f.faqIndex,rank:rank<0?null:rank+1,
    score:rank<0?null:inspected.ranking[rank].neuralRankScore,
    excludedBy:rank<0?(inspected.trace.rejections.find(r=>r.url===f.url&&r.faqIndex===f.faqIndex)?.reason??'not_verified'):null};
  });
  if(!expected.length)throw Error('DIAGNOSTIC_MISSING_PUBLIC_ANNOTATION');
  return {id:hash(normalizeText(c.question)),question:c.question,category,
   answerHash:hash(result.answer.answer),sourcesHash:hash(result.answer.sources),
   eligibleCandidates:inspected.ranking.length,topScore:top?.neuralRankScore??null,
   runnerUpScore:runner?.neuralRankScore??null,calibratedConfidence:false,
   rejectionCounts:Object.fromEntries([...new Set(inspected.trace.rejections.map(r=>r.reason))].sort().map(reason=>[reason,inspected.trace.rejections.filter(r=>r.reason===reason).length])),
   expectedAnnotationDiagnostics:expected,annotationsUsedForRanking:false};
 });
 return {version:'nara-structure-diagnostics-v1',weightsHash:artifact.weightsHash,featureSchema:artifact.featureSchema,
  cases:rows.length,categories:Object.fromEntries(['answered','no_admissible_faq','below_score','ambiguous'].map(k=>[k,rows.filter(r=>r.category===k).length])),
  records:rows,trainingPerformed:false,thresholdsChanged:false,runtimeIntegrated:false,productionApproved:false,
  limitation:'Known development cases. Annotations explain the completed ranking; they never choose answers, alter labels, or train the model. Scores are not calibrated confidence.'};
}
