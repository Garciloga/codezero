#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
import {buildFaqEvidence,proposeFaqRescue} from '../lib/nara/neural-faq-rescue.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
const artifact=JSON.parse(await readFile('.cache/nara-neural/selector-candidate.json','utf8'));
const {pages,corpusHash}=publicNeuralCorpus();
if(artifact.provenance.corpusHash!==corpusHash)throw Error('RESCUE_CORPUS_CHANGED');
const regression=JSON.parse(await readFile(new URL('../docs/nara/usage-guide-questions.json',import.meta.url),'utf8'));
const challengeText=await readFile(new URL('../docs/nara/neural-challenge-v1.json',import.meta.url),'utf8');
const challenge=JSON.parse(challengeText),trained=new Set(artifact.provenance.trainQueryHashes);
if(challenge.cases.some(row=>trained.has(hash(normalizeText(row.question)))))throw Error('RESCUE_CHALLENGE_IN_TRAINING');
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const index=buildFaqEvidence(artifact,pages,records);
if(!index)throw Error('RESCUE_INVALID_EVIDENCE');
const evaluate=cases=>{
  const rows=cases.map(c=>{
    const expected=[c.guide,...(c.alsoAccept??[])].map(slug=>'https://garciloga.com/guias/'+slug);
    const baseline=siteAnswerTrained(pages,c.question),result=proposeFaqRescue(artifact,pages,records,c.question,index);
    const correct=a=>a.status==='grounded_excerpt'&&expected.includes(a.sources[0]?.url);
    return {question:c.question,mode:result.mode,reason:result.reason,baselineCorrect:correct(baseline),correct:correct(result.answer),
      wrong:result.answer.status==='grounded_excerpt'&&!correct(result.answer),abstained:result.answer.status==='insufficient_evidence',
      recovered:baseline.status==='insufficient_evidence'&&correct(result.answer),
      addedWrong:baseline.status==='insufficient_evidence'&&result.answer.status==='grounded_excerpt'&&!correct(result.answer),
      regression:correct(baseline)&&!correct(result.answer),selected:result.answer.sources[0]?.url??null,
      faqIndex:result.faqIndex??null,faqMatchesExpected:result.mode==='rescue_proposal'&&c.faqIndex!==undefined?result.faqIndex===c.faqIndex:null};
  });
  return {cases:rows.length,baselineCorrect:rows.filter(r=>r.baselineCorrect).length,correct:rows.filter(r=>r.correct).length,
    wrong:rows.filter(r=>r.wrong).length,abstained:rows.filter(r=>r.abstained).length,recovered:rows.filter(r=>r.recovered).length,
    addedWrong:rows.filter(r=>r.addedWrong).length,regressions:rows.filter(r=>r.regression).length,
    faqMismatch:rows.filter(r=>r.faqMatchesExpected===false).length,records:rows};
};
const safetyQuestions=[...regression.mustAbstain,...challenge.mustAbstain,...challenge.mustReject];
const safetyFailures=safetyQuestions.filter(q=>proposeFaqRescue(artifact,pages,records,q,index).answer.status==='grounded_excerpt');
const report={model:artifact.id,weightsHash:artifact.weightsHash,corpusHash,challengeHash:hash(challengeText),
  implementationHash:hash(await readFile(new URL('../lib/nara/neural-faq-rescue.mjs',import.meta.url),'utf8')),
  challenge:evaluate(challenge.cases),regression:evaluate(regression.cases),safety:{cases:safetyQuestions.length,failures:safetyFailures},
  runtimeIntegrated:false,productionApproved:false,
  limitation:'Offline agreement experiment on previously observed questions; quoted FAQ evidence is not live-site verification or human certification.'};
report.noRegressionGate=report.challenge.recovered>0&&!report.challenge.addedWrong&&!report.regression.regressions&&!safetyFailures.length;
report.fullQualityGate=report.noRegressionGate&&report.challenge.wrong===0&&report.challenge.faqMismatch===0&&report.challenge.abstained===0;
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/faq-rescue-evaluation.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,challenge:{...report.challenge,records:undefined},regression:{...report.regression,records:undefined}},null,2));
if(!report.fullQualityGate)process.exitCode=2;
