#!/usr/bin/env node
// Local comparison only. No runtime integration, promotion or external services.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {QUERY_VARIANT_RECIPE,publicQuestionVariants} from './lib/nara-public-query-variants.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {makeFaqPairDataset} from './lib/nara-faq-pair-dataset.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
import {auditFeatureRepresentation} from './lib/nara-feature-audit.mjs';
import {CANDIDATE_PAIR_SCHEMA,CANDIDATE_PAIR_FEATURES,candidateFaqPairFeatures} from '../lib/nara/faq-pair-candidate-features.mjs';
import {trainSelector} from '../lib/nara/neural-selector-training.mjs';
const augmented=process.argv.includes('--question-variants');
const baseline=makeFaqPairDataset(),original=makeFaqPairDataset({encodePair:candidateFaqPairFeatures});
const candidate=augmented?makeFaqPairDataset({encodePair:candidateFaqPairFeatures,queryVariants:publicQuestionVariants}):original;
for(const key of ['trainQueryHashes','validationQueryHashes','trainGroups','validationGroups'])
 if(hash(baseline[key])!==hash(original[key]))throw Error('CANDIDATE_PARTITION_CHANGED');
for(const key of ['train','validation']){
 if(baseline[key].length!==original[key].length)throw Error('CANDIDATE_SAMPLE_COUNT_CHANGED');
 for(let i=0;i<baseline[key].length;i++){
  const a=baseline[key][i],b=original[key][i];
  if(a.label!==b.label||a.group!==b.group||hash(a.vector.values)!==hash(b.vector.values.filter(([index])=>index<12)))throw Error('CANDIDATE_PAIR_CHANGED');
 }
}
if(augmented){
 for(const key of ['trainGroups','validationGroups'])if(hash(original[key])!==hash(candidate[key]))throw Error('VARIANT_GROUP_PARTITION_CHANGED');
 const all=new Set([...candidate.trainQueryHashes,...candidate.validationQueryHashes]);
 for(const path of ['neural-challenge-v1.json','neural-review-challenge-v1.json','neural-faq-transfer-v1.json']){
  const fixture=JSON.parse(await readFile('docs/nara/'+path,'utf8'));
  if(fixture.cases.some(c=>all.has(hash(normalizeText(c.question)))))throw Error('VARIANT_CHALLENGE_IN_TRAINING');
 }
 const previous=new Set([...original.trainQueryHashes,...original.validationQueryHashes]);
 const regression=JSON.parse(await readFile('docs/nara/usage-guide-questions.json','utf8'));
 if(regression.cases.some(c=>all.has(hash(normalizeText(c.question)))&&!previous.has(hash(normalizeText(c.question)))))throw Error('VARIANT_ADDS_REGRESSION_QUESTION');
}
const trained=trainSelector(candidate.train,CANDIDATE_PAIR_FEATURES.length,2,{hidden:16,validation:candidate.validation});
const paths=['scripts/nara-faq-candidate-train.mjs','scripts/lib/nara-faq-pair-dataset.mjs',
 'lib/nara/faq-pair-candidate-features.mjs','lib/nara/faq-pair-features.mjs',
 'scripts/lib/nara-feature-audit.mjs','lib/nara/neural-selector-training.mjs','lib/nara/neural-selector.mjs',
 'lib/nara/site-retrieval-v2.mjs','lib/nara/faq-normalization.mjs','lib/nara/faq-audience.mjs',
 'lib/nara/question-evidence-requirements.mjs','lib/nara/site-brain.mjs','lib/nara/learned-lexicon.mjs',
 'lib/nara/neural-network.mjs','lib/nara/neural-features.mjs','scripts/lib/nara-neural-dataset.mjs',
 'scripts/lib/nara-public-query-variants.mjs','lib/nara-input-safety.mjs','lib/nara/site-question-scope.mjs'];
const artifact={version:'nara-faq-structure-experiment-v1',featureSchema:CANDIDATE_PAIR_SCHEMA,
 featureNames:CANDIDATE_PAIR_FEATURES,owner:'Garciloga',model:trained.model,weightsHash:hash(trained.model.weights),sources:candidate.sources,
 provenance:{queryVariantRecipe:augmented?QUERY_VARIANT_RECIPE:null,originalCandidateDatasetHash:hash({train:original.train,validation:original.validation}),corpusHash:candidate.corpusHash,datasetHash:hash({train:candidate.train,validation:candidate.validation}),
  baselineDatasetHash:hash({train:baseline.train,validation:baseline.validation}),
  trainQueryHashes:candidate.trainQueryHashes,validationQueryHashes:candidate.validationQueryHashes,
  trainGroups:candidate.trainGroups,validationGroups:candidate.validationGroups,config:trained.config,
  implementationHashes:Object.fromEntries(await Promise.all(paths.map(async p=>[p,hash(await readFile(p,'utf8'))])))},
 metrics:{trainingBefore:trained.before,trainingAfter:trained.after,selectedEpoch:trained.bestEpoch,history:trained.history,steps:trained.steps},
 representation:{baseline:auditFeatureRepresentation({...baseline,dimensions:12}),candidate:auditFeatureRepresentation({...candidate,dimensions:CANDIDATE_PAIR_FEATURES.length})},
 restrictions:{generative:false,privateData:false,autoPublish:false,runtimeIntegrated:false,productionApproved:false,liveWebsiteVerified:false}};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile(augmented?'.cache/nara-neural/faq-structure-variants-candidate.json':'.cache/nara-neural/faq-structure-candidate.json',JSON.stringify(artifact)+'\n',{mode:0o600});
console.log(JSON.stringify({weightsHash:artifact.weightsHash,parameters:artifact.model.weights.length,metrics:artifact.metrics,representation:artifact.representation,applied:false},null,2));
