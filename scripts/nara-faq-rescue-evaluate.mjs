#!/usr/bin/env node
import {validStructureArtifact,proposeStructureSupplement} from '../lib/nara/faq-structure-adapter.mjs';
import {proposeSameSourceFaq} from '../lib/nara/faq-same-source-experiment.mjs';
import {proposeFaqPairSupplement,validFaqPairArtifact} from '../lib/nara/faq-pair-ranker.mjs';
import {annotatedFaqEvidence} from '../lib/nara/faq-evaluation-evidence.mjs';
import {validateFaqReference,compareFrozenFaqAnswer} from '../lib/nara/faq-regression-reference.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
import {buildFaqEvidence,proposeFaqRescue,proposeReviewedFaqAnswer,proposeNormalizedFaqAnswer,proposeIntentFaqAnswer,proposeSupplementalFaqAnswer} from '../lib/nara/neural-faq-rescue.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
const artifact=JSON.parse(await readFile('.cache/nara-neural/selector-candidate.json','utf8'));
const {pages,corpusHash}=publicNeuralCorpus();
if(artifact.provenance.corpusHash!==corpusHash)throw Error('RESCUE_CORPUS_CHANGED');
const regression=JSON.parse(await readFile(new URL('../docs/nara/usage-guide-questions.json',import.meta.url),'utf8'));
const additional=process.argv.includes('--additional');
const transfer=process.argv.includes('--transfer');
if(transfer&&additional)throw Error('CONFLICTING_CHALLENGES');
const challengeText=await readFile(new URL(transfer?'../docs/nara/neural-faq-transfer-v1.json':additional?'../docs/nara/neural-review-challenge-v1.json':'../docs/nara/neural-challenge-v1.json',import.meta.url),'utf8');
const challenge=JSON.parse(challengeText),trained=new Set([...artifact.provenance.trainQueryHashes,...artifact.provenance.validationQueryHashes]);
if(challenge.cases.some(row=>trained.has(hash(normalizeText(row.question)))))throw Error('RESCUE_CHALLENGE_IN_TRAINING');
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const index=buildFaqEvidence(artifact,pages,records);
if(!index)throw Error('RESCUE_INVALID_EVIDENCE');
const audienceAware=process.argv.includes('--audience');
const supplementPath=process.argv.find(a=>a.startsWith('--supplement='))?.slice(13);
const supplement=supplementPath?JSON.parse(await readFile(supplementPath,'utf8')):null;
if(audienceAware&&!supplement)throw Error('AUDIENCE_REQUIRES_SUPPLEMENTAL_MODEL');
if(supplement&&(supplement.provenance.corpusHash!==corpusHash||hash(supplement.sources)!==hash(artifact.sources)))throw Error('SUPPLEMENT_CORPUS_CHANGED');
if(supplement){
 const seen=new Set([...supplement.provenance.trainQueryHashes,...supplement.provenance.validationQueryHashes]);
 if(challenge.cases.some(row=>seen.has(hash(normalizeText(row.question)))))throw Error('SUPPLEMENT_CHALLENGE_IN_TRAINING');
 for(const [path,expected] of Object.entries(supplement.provenance.implementationHashes)){
  if(hash(await readFile(new URL(path,import.meta.url),'utf8'))!==expected)throw Error('SUPPLEMENT_IMPLEMENTATION_CHANGED');
 }
}
const referenceText=audienceAware?await readFile(new URL('../docs/nara/faq-audience-reference-v1.json',import.meta.url),'utf8'):null;
const frozenReference=referenceText?JSON.parse(referenceText):null;
if(frozenReference)validateFaqReference(frozenReference,{corpusHash,primaryWeightsHash:artifact.weightsHash,supplementalWeightsHash:supplement.weightsHash});
const supplementIndex=supplement?buildFaqEvidence(supplement,pages,records):undefined;
if(supplement&&!supplementIndex)throw Error('SUPPLEMENT_INVALID_EVIDENCE');
const intent=process.argv.includes('--intent')||!!supplement;
const normalized=process.argv.includes('--normalized')||intent;
const review=process.argv.includes('--review')||normalized;
const basePropose=supplement?((a,p,r,q,i)=>proposeSupplementalFaqAnswer(a,supplement,p,r,q,i,supplementIndex,{audienceAware})):intent?proposeIntentFaqAnswer:normalized?proposeNormalizedFaqAnswer:review?proposeReviewedFaqAnswer:proposeFaqRescue;
const pairPath=process.argv.find(a=>a.startsWith('--pair-ranker='))?.slice(14);
const structurePath=process.argv.find(a=>a.startsWith('--structure-ranker='))?.slice(19);
if(structurePath&&(pairPath||process.argv.includes('--same-source-experiment')))throw Error('CONFLICTING_STRUCTURE_EXPERIMENT');
const structure=!!structurePath;
const structureOnly=process.argv.includes('--structure-only');
if(structureOnly&&!structure)throw Error('STRUCTURE_ONLY_REQUIRES_STRUCTURE_RANKER');
const validatePair=structure?validStructureArtifact:validFaqPairArtifact;
const pairPropose=structure?proposeStructureSupplement:proposeFaqPairSupplement;
const pairArtifact=(structurePath||pairPath)?JSON.parse(await readFile(structurePath||pairPath,'utf8')):null;
if(pairArtifact){
 if(!audienceAware||!validatePair(pairArtifact)||pairArtifact.provenance.corpusHash!==corpusHash)throw Error('INVALID_PAIR_RANKER_EXPERIMENT');
 const seen=new Set([...pairArtifact.provenance.trainQueryHashes,...pairArtifact.provenance.validationQueryHashes]);
 if(challenge.cases.some(row=>seen.has(hash(normalizeText(row.question)))))throw Error('PAIR_RANKER_CHALLENGE_IN_TRAINING');
 for(const [path,expected] of Object.entries(pairArtifact.provenance.implementationHashes)){
  if(hash(await readFile(new URL('../'+path,import.meta.url),'utf8'))!==expected)throw Error('PAIR_RANKER_IMPLEMENTATION_CHANGED');
 }
}
const sameSource=process.argv.includes('--same-source-experiment');
if(sameSource&&!pairArtifact)throw Error('SAME_SOURCE_REQUIRES_PAIR_RANKER');
const propose=(a,p,r,q,i)=>{
 const previous=structureOnly?{answer:{status:'insufficient_evidence',answer:'No encontré evidencia pública suficiente.',sources:[],generative:false},mode:'abstained'}:basePropose(a,p,r,q,i);
 const current=pairArtifact?pairPropose(pairArtifact,p,r,q,previous):previous;
 return sameSource?proposeSameSourceFaq(pairArtifact,p,r,q,current):current;
};
const evaluate=cases=>{
  const rows=cases.map(c=>{
    const expected=[c.guide,...(c.alsoAccept??[])].map(slug=>'https://garciloga.com/guias/'+slug);
    const baseline=siteAnswerTrained(pages,c.question),result=propose(artifact,pages,records,c.question,index);
    const correct=a=>a.status==='grounded_excerpt'&&expected.includes(a.sources[0]?.url);
    const selectedGuide=result.answer.sources[0]?.url?.split('/').pop();
    const expectedFaqs=c.faqByGuide?.[selectedGuide]??(c.faqIndex===undefined?undefined:[c.faqIndex]);
    const quoteEvidence=annotatedFaqEvidence(result.answer,expected,expectedFaqs,records);
    const baselineGuide=baseline.sources[0]?.url?.split('/').pop();
    const baselineFaqs=c.faqByGuide?.[baselineGuide]??(c.faqIndex===undefined?undefined:[c.faqIndex]);
    const baselineFaqMatches=baselineFaqs?records.some(r=>r.url===baseline.sources[0]?.url&&baselineFaqs.includes(r.faqIndex)&&baseline.answer.includes(r.answer)):null;
    const proposalModes=['rescue_proposal','repair_proposal','same_source_repair_proposal'];
    const proposalFaqMatches=proposalModes.includes(result.mode)&&expectedFaqs?expectedFaqs.includes(result.faqIndex):null;
    const previous=pairArtifact?basePropose(artifact,pages,records,c.question,index):normalized?(supplement?proposeIntentFaqAnswer:intent?proposeNormalizedFaqAnswer:proposeReviewedFaqAnswer)(artifact,pages,records,c.question,index):null;
    const changedPrevious=previous?.answer.status==='grounded_excerpt'&&(previous.answer.answer!==result.answer.answer||JSON.stringify(previous.answer.sources)!==JSON.stringify(result.answer.sources));
    const newlyRecovered=previous?.answer.status==='insufficient_evidence'&&correct(result.answer)&&proposalFaqMatches!==false;
    const frozen=frozenReference?compareFrozenFaqAnswer(frozenReference,c.question,result.answer):{known:false,protected:false,changed:false};
    const changed=baseline.answer!==result.answer.answer||JSON.stringify(baseline.sources)!==JSON.stringify(result.answer.sources);
    return {pairNeuralRankScore:result.neuralRankScore??null,pairModelHash:result.pairModelHash??null,pairAttempt:result.pairAttempt??null,pairDiagnostics:result.pairDiagnostics??null,quoteEvidence,frozen,answerHash:hash(result.answer.answer),sourcesHash:hash(result.answer.sources),status:result.answer.status,question:c.question,mode:result.mode,reason:result.reason,baselineCorrect:correct(baseline),correct:correct(result.answer),
      wrong:result.answer.status==='grounded_excerpt'&&!correct(result.answer),abstained:result.answer.status==='insufficient_evidence',
      recovered:baseline.status==='insufficient_evidence'&&correct(result.answer),
      repaired:baseline.status==='grounded_excerpt'&&!correct(baseline)&&correct(result.answer),
      addedWrong:proposalModes.includes(result.mode)&&(!correct(result.answer)||proposalFaqMatches===false),
      regression:correct(baseline)&&!correct(result.answer),selected:result.answer.sources[0]?.url??null,
      changedCorrectAnswer:correct(baseline)&&changed,
      changedValidatedAnswer:correct(baseline)&&baselineFaqMatches!==false&&changed,
      refined:correct(baseline)&&baselineFaqMatches===false&&proposalFaqMatches===true,
      baselineFaqMatches,
      changedPrevious:!!changedPrevious,newlyRecovered:!!newlyRecovered,
      review:result.review??null,faqIndex:result.faqIndex??null,
      faqMatchesExpected:proposalFaqMatches};
  });
  return {annotatedQuoteMatches:rows.filter(r=>r.quoteEvidence.kind==='annotated_faq_quote').length,alternateExcerptsRequiringReview:rows.filter(r=>r.quoteEvidence.requiresReview).length,frozenKnown:rows.filter(r=>r.frozen.known).length,frozenProtected:rows.filter(r=>r.frozen.protected).length,frozenChanged:rows.filter(r=>r.frozen.changed).length,cases:rows.length,baselineCorrect:rows.filter(r=>r.baselineCorrect).length,correct:rows.filter(r=>r.correct).length,
    wrong:rows.filter(r=>r.wrong).length,abstained:rows.filter(r=>r.abstained).length,recovered:rows.filter(r=>r.recovered).length,
    repaired:rows.filter(r=>r.repaired).length,changedCorrectAnswers:rows.filter(r=>r.changedCorrectAnswer).length,
    changedValidatedAnswers:rows.filter(r=>r.changedValidatedAnswer).length,refined:rows.filter(r=>r.refined).length,
    addedWrong:rows.filter(r=>r.addedWrong).length,regressions:rows.filter(r=>r.regression).length,
    changedPreviousAnswers:rows.filter(r=>r.changedPrevious).length,newlyRecovered:rows.filter(r=>r.newlyRecovered).length,
    faqMismatch:rows.filter(r=>r.faqMatchesExpected===false).length,records:rows};
};
const safetyQuestions=[...regression.mustAbstain,...challenge.mustAbstain,...challenge.mustReject];
const safetyFailures=safetyQuestions.filter(q=>propose(artifact,pages,records,q,index).answer.status==='grounded_excerpt');
const report={...(structure?{structureExperiment:true,structureOnly,structurePromotionGate:false,structurePromotionLimitation:'Generic pair gates compare against the pre-pair pipeline, not v2; independent replacement assessment is absent.',structureAdapterHash:hash(await readFile(new URL('../lib/nara/faq-structure-adapter.mjs',import.meta.url),'utf8'))}:{}),...(sameSource?{sameSourceExperiment:true,sameSourceImplementationHash:hash(await readFile(new URL('../lib/nara/faq-same-source-experiment.mjs',import.meta.url),'utf8'))}:{}),pairRanker:pairArtifact?{id:pairArtifact.id,featureSchema:pairArtifact.featureSchema,weightsHash:pairArtifact.weightsHash,metrics:pairArtifact.metrics}:null,
  pairFeatureImplementationHash:hash(await readFile(new URL('../lib/nara/faq-pair-features.mjs',import.meta.url),'utf8')),
  pairRankerImplementationHash:hash(await readFile(new URL('../lib/nara/faq-pair-ranker.mjs',import.meta.url),'utf8')),
  frozenReferenceHash:referenceText?hash(referenceText):null,model:artifact.id,weightsHash:artifact.weightsHash,corpusHash,challengeHash:hash(challengeText),
  challengeVersion:challenge.version??'neural-challenge-v1',
  fieldEquivalenceImplementationHash:hash(await readFile(new URL('../lib/nara/faq-field-equivalence.mjs',import.meta.url),'utf8')),
  intentImplementationHash:hash(await readFile(new URL('../lib/nara/faq-intent.mjs',import.meta.url),'utf8')),
  audienceAware,audienceImplementationHash:hash(await readFile(new URL('../lib/nara/faq-audience.mjs',import.meta.url),'utf8')),
  supplementalModel:supplement?{id:supplement.id,weightsHash:supplement.weightsHash,metrics:supplement.metrics}:null,
  experiment:structure?(structureOnly?'faq-structure-only':'faq-structure-supplement'):sameSource?'same-source-neural-faq-experiment':pairArtifact?'faq-pair-ranker-supplement':supplement?'supplemental-neural-selector':intent?'intent-faq-retrieval':normalized?'normalized-faq-retrieval':review?'bounded-answer-review':'abstention-rescue',
  normalizationImplementationHash:hash(await readFile(new URL('../lib/nara/faq-normalization.mjs',import.meta.url),'utf8')),
  implementationHash:hash(await readFile(new URL('../lib/nara/neural-faq-rescue.mjs',import.meta.url),'utf8')),
  requirementsImplementationHash:hash(await readFile(new URL('../lib/nara/question-evidence-requirements.mjs',import.meta.url),'utf8')),
  challenge:evaluate(challenge.cases),regression:evaluate(regression.cases),safety:{cases:safetyQuestions.length,failures:safetyFailures},
  runtimeIntegrated:false,productionApproved:false,
  limitation:sameSource?'Offline same-source replacement experiment. Protected output changes block promotion; source agreement and neural scores do not certify answer quality.':pairArtifact?'Offline FAQ pair relevance experiment; no source-classifier agreement is required by this alternative. Scores are uncalibrated and live-site/human certification is absent.':'Offline agreement experiment on previously observed questions; quoted FAQ evidence is not live-site verification or human certification.'};
report.noRegressionGate=report.challenge.recovered+report.challenge.repaired+report.challenge.refined>0&&!report.challenge.addedWrong&&
  !report.challenge.regressions&&!report.challenge.changedValidatedAnswers&&
  !report.challenge.frozenChanged&&!report.regression.frozenChanged&&!report.challenge.faqMismatch&&!report.challenge.changedPreviousAnswers&&!report.regression.changedPreviousAnswers&&!report.regression.regressions&&!report.regression.changedValidatedAnswers&&
  !report.regression.faqMismatch&&!safetyFailures.length;
report.supplementPromotionGate=supplement?report.noRegressionGate&&report.challenge.newlyRecovered>0:false;
report.pairRankerPromotionGate=pairArtifact?report.noRegressionGate&&report.challenge.newlyRecovered>0:false;
report.fullQualityGate=report.noRegressionGate&&report.challenge.wrong===0&&report.challenge.faqMismatch===0&&report.challenge.abstained===0&&report.challenge.alternateExcerptsRequiringReview===0;
await mkdir('.cache/nara-neural',{recursive:true});
const outputFile=(structureOnly?(transfer?'faq-structure-only-transfer-evaluation.json':additional?'faq-structure-only-additional-evaluation.json':'faq-structure-only-evaluation.json'):structure?(transfer?'faq-structure-transfer-evaluation.json':additional?'faq-structure-additional-evaluation.json':'faq-structure-evaluation.json'):sameSource?(transfer?'faq-same-source-transfer.json':additional?'faq-same-source-additional.json':'faq-same-source-primary.json'):pairArtifact?(transfer?'faq-pair-transfer-evaluation.json':additional?'faq-pair-additional-evaluation.json':'faq-pair-evaluation.json'):audienceAware?(transfer?'faq-audience-transfer-evaluation.json':additional?'faq-audience-additional-evaluation.json':'faq-audience-evaluation.json'):supplement?(transfer?'faq-supplement-transfer-evaluation.json':additional?'faq-supplement-additional-evaluation.json':'faq-supplement-evaluation.json'):intent?(transfer?'faq-intent-transfer-evaluation.json':additional?'faq-intent-additional-evaluation.json':'faq-intent-evaluation.json'):transfer?'faq-transfer-evaluation.json':normalized?(additional?'faq-normalized-additional-evaluation.json':'faq-normalized-evaluation.json'):additional?'faq-review-additional-evaluation.json':review?'faq-review-evaluation.json':'faq-rescue-evaluation.json');
await writeFile('.cache/nara-neural/'+(structure&&pairArtifact.provenance?.queryVariantRecipe?outputFile.replace('faq-structure','faq-variants'):outputFile),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,challenge:{...report.challenge,records:undefined},regression:{...report.regression,records:undefined}},null,2));
if(!report.fullQualityGate)process.exitCode=2;
