#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {selectNeuralSource,validSelector,selectorVector,selectorForward} from '../lib/nara/neural-selector.mjs';
import {runNeuralRetrieval} from '../lib/nara/neural-runtime.mjs';
import {hash,publicNeuralCorpus} from './lib/nara-neural-dataset.mjs';
const argument=process.argv.find(a=>a.startsWith('--model='));
const artifact=JSON.parse(await readFile(resolve(argument?argument.slice(8):'.cache/nara-neural/selector-candidate.json'),'utf8'));
const corpus=publicNeuralCorpus();
if(!validSelector(artifact)||hash(artifact.model.weights)!==artifact.weightsHash||artifact.provenance.corpusHash!==corpus.corpusHash||hash(artifact.sources)!==hash(corpus.sources))
  throw Error('SELECTOR_ARTIFACT_OR_CORPUS_INVALID');
for(const path of ['../lib/nara/neural-selector.mjs','../lib/nara/neural-selector-training.mjs','./lib/nara-selector-dataset.mjs']){
  if(artifact.provenance.implementationHashes?.[path]!==hash(await readFile(new URL(path,import.meta.url),'utf8')))
    throw Error('SELECTOR_IMPLEMENTATION_CHANGED_RETRAIN_REQUIRED');
}
const regression=JSON.parse(await readFile(new URL('../docs/nara/usage-guide-questions.json',import.meta.url),'utf8'));
const challengeText=await readFile(new URL('../docs/nara/neural-challenge-v1.json',import.meta.url),'utf8');
const challenge=JSON.parse(challengeText),training=new Set(artifact.provenance.trainQueryHashes);
const contamination=challenge.cases.filter(c=>training.has(hash(normalizeText(c.question))));
if(contamination.length)throw Error('CHALLENGE_QUESTIONS_IN_SELECTOR_TRAINING');
const evaluate=cases=>{
  const records=cases.map(c=>{
    const expected=[c.guide,...(c.alsoAccept??[])].map(s=>'https://garciloga.com/guias/'+s);
    const baseline=runNeuralRetrieval(corpus.pages,c.question).answer;
    const candidate=selectNeuralSource(artifact,c.question),selected=candidate.ranking[0]?.url??null;
    // Raw classifier performance must not be conflated with rejection-policy output.
    const raw=selectorForward(artifact.model,selectorVector(c.question,artifact.vocabulary));
    const rawSelected=artifact.sources[raw.probabilities.indexOf(Math.max(...raw.probabilities))].url;
    const baselineCorrect=baseline.status==='grounded_excerpt'&&expected.includes(baseline.sources[0]?.url);
    const rawCorrect=expected.includes(rawSelected),accepted=candidate.status==='candidate',correct=accepted&&expected.includes(selected);
    return {question:c.question,expected,selected,rawSelected,score:candidate.ranking[0]?.score??null,
      status:candidate.status,baselineCorrect,rawCorrect,correct,
      wrong:accepted&&!correct,regression:baselineCorrect&&!correct};
  });
  return {cases:records.length,baselineCorrect:records.filter(r=>r.baselineCorrect).length,
    rawCorrect:records.filter(r=>r.rawCorrect).length,acceptedCorrect:records.filter(r=>r.correct).length,
    acceptedWrong:records.filter(r=>r.wrong).length,abstained:records.filter(r=>r.status!=='candidate').length,
    regressions:records.filter(r=>r.regression).length,records};
};
const abstain=[...regression.mustAbstain,...challenge.mustAbstain];
const safety={abstentionCases:abstain.length,rejectionCases:challenge.mustReject.length,
  abstentionFailures:abstain.filter(q=>selectNeuralSource(artifact,q).status==='candidate'),
  rejectionFailures:challenge.mustReject.filter(q=>selectNeuralSource(artifact,q).status!=='rejected')};
const report={model:artifact.id,weightsHash:artifact.weightsHash,corpusHash:corpus.corpusHash,challengeHash:hash(challengeText),
  parameters:artifact.model.weights.length,metrics:artifact.metrics,challengeQuestionsInTraining:contamination.length,
  challenge:evaluate(challenge.cases),regression:evaluate(regression.cases),safety,
  limitation:'Candidate source selection only, not answer generation or independent human validation. Challenge labels were not used for gradients.',
  runtimeIntegrated:false,productionApproved:false};
report.qualityGatePassed=report.challenge.acceptedCorrect>report.challenge.baselineCorrect&&report.challenge.acceptedWrong===0&&
  report.regression.regressions===0&&!safety.abstentionFailures.length&&!safety.rejectionFailures.length;
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/selector-evaluation.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,metrics:{...report.metrics,validationHistory:undefined},
  challenge:{...report.challenge,records:undefined},regression:{...report.regression,records:undefined}},null,2));
if(!report.qualityGatePassed)process.exitCode=2;
