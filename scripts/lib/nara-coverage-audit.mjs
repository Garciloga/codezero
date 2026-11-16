// Offline diagnostics only. Expected labels describe failures; never choose answers.
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {hash} from './nara-neural-dataset.mjs';
import {validSelector,selectNeuralSource} from '../../lib/nara/neural-selector.mjs';
import {buildFaqEvidence,rankFaqEvidence,proposeReviewedFaqAnswer} from '../../lib/nara/neural-faq-rescue.mjs';
import {questionEvidenceRequirements} from '../../lib/nara/question-evidence-requirements.mjs';

export function prepareCoverageAudit({artifact,pages,records,corpusHash}){
  if(!validSelector(artifact)||hash(artifact.model.weights)!==artifact.weightsHash||artifact.provenance?.corpusHash!==corpusHash||hash(artifact.sources)!==corpusHash)
    throw Error('AUDIT_INVALID_MODEL_OR_CORPUS');
  const trained=new Set([...(artifact.provenance.trainQueryHashes??[]),...(artifact.provenance.validationQueryHashes??[])]);
  const index=buildFaqEvidence(artifact,pages,records);
  if(!index)throw Error('AUDIT_INVALID_EVIDENCE');
  // A partial/stale corpus must not silently look like a knowledge gap.
  for(const source of artifact.sources){
    const page=pages.find(p=>p.url===source.url);
    if(!page||!allowedNeuralPage(page)||hash({url:page.url,title:page.title,text:page.text})!==source.sha256)
      throw Error('AUDIT_SOURCE_CHANGED');
  }
  return {trained,index};
}
export function auditCoverage({artifact,pages,records,corpusHash,fixtures}){
  const {trained,index}=prepareCoverageAudit({artifact,pages,records,corpusHash});
  const cases=[];
  for(const fixture of fixtures){
    for(const row of fixture.cases){
      if(trained.has(hash(normalizeText(row.question))))throw Error('AUDIT_QUESTION_IN_TRAINING_OR_VALIDATION');
      const expected=[row.guide,...(row.alsoAccept??[])].map(slug=>'https://garciloga.com/guias/'+slug);
      // Labels may diagnose but may not supply a question or answer to retrieval.
      const proposal=proposeReviewedFaqAnswer(artifact,pages,records,row.question,index);
      if(proposal.mode==='rejected')throw Error('AUDIT_UNSAFE_QUESTION');
      if(proposal.answer.status!=='insufficient_evidence')continue;
      const selector=selectNeuralSource(artifact,row.question);
      const ranking=rankFaqEvidence(index,row.question,questionEvidenceRequirements(row.question));
      const expectedFaqs=records.filter(r=>expected.includes(r.url)&&
        (row.faqByGuide?.[r.url.split('/').pop()]??[row.faqIndex]).includes(r.faqIndex));
      if(!expectedFaqs.length)throw Error('AUDIT_EXPECTED_FAQ_MISSING');
      const literal=expectedFaqs.every(r=>pages.some(p=>p.url===r.url&&p.text.includes(r.question+' '+r.answer)));
      if(!literal)throw Error('AUDIT_EXPECTED_QUOTE_CHANGED');
      const expectedNeuralRank=selector.ranking.findIndex(r=>expected.includes(r.url));
      const expectedFaqRank=ranking.findIndex(r=>expectedFaqs.some(f=>f.url===r.url&&f.faqIndex===r.faqIndex));
      cases.push({fixture:fixture.version,question:row.question,reason:proposal.reason,
        sourceCoverage:'verified_repository_faq',liveWebsiteVerified:false,
        expected:expectedFaqs.map(({url,faqIndex,question,answer})=>({url,faqIndex,question,answer})),
        selectorStatus:selector.status,expectedNeuralRank:expectedNeuralRank<0?null:expectedNeuralRank+1,
        expectedFaqRank:expectedFaqRank<0?null:expectedFaqRank+1,
        neuralTop:selector.ranking.slice(0,3),faqTop:ranking.slice(0,3),
        suggestedAction:proposal.reason==='neural_faq_disagreement'?'review_source_discrimination':
          proposal.reason==='ambiguous_faq'?'review_faq_discrimination':'review_selector_rejection',
        automaticTrainingAllowed:false,ownerReviewRequired:true});
    }
  }
  const reasons={};for(const row of cases)reasons[row.reason]=(reasons[row.reason]??0)+1;
  return {version:'nara-coverage-audit-v1',corpusHash,weightsHash:artifact.weightsHash,
    cases:cases.length,reasons,
    diagnostics:{expectedSourceNeuralTop1:cases.filter(r=>r.expectedNeuralRank===1).length,
      expectedFaqSurvivesRanking:cases.filter(r=>r.expectedFaqRank!==null).length,
      expectedFaqAbsentFromRanking:cases.filter(r=>r.expectedFaqRank===null).length},
    records:cases,labelsUsedOnlyForDiagnosis:true,
    runtimeIntegrated:false,productionApproved:false,
    limitation:'Known development questions; repository quotes do not certify the live website. No automatic learning, publication or threshold changes.'};
}
