#!/usr/bin/env node
// Local comparison only. No runtime integration, promotion or external services.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {makeFaqPairDataset} from './lib/nara-faq-pair-dataset.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
import {auditFeatureRepresentation} from './lib/nara-feature-audit.mjs';
import {CANDIDATE_PAIR_SCHEMA,CANDIDATE_PAIR_FEATURES,candidateFaqPairFeatures} from '../lib/nara/faq-pair-candidate-features.mjs';
import {trainSelector} from '../lib/nara/neural-selector-training.mjs';
const baseline=makeFaqPairDataset(),candidate=makeFaqPairDataset({encodePair:candidateFaqPairFeatures});
for(const key of ['trainQueryHashes','validationQueryHashes','trainGroups','validationGroups'])
 if(hash(baseline[key])!==hash(candidate[key]))throw Error('CANDIDATE_PARTITION_CHANGED');
for(const key of ['train','validation']){
 if(baseline[key].length!==candidate[key].length)throw Error('CANDIDATE_SAMPLE_COUNT_CHANGED');
 for(let i=0;i<baseline[key].length;i++){
  const a=baseline[key][i],b=candidate[key][i];
  if(a.label!==b.label||a.group!==b.group||hash(a.vector.values)!==hash(b.vector.values.filter(([index])=>index<12)))throw Error('CANDIDATE_PAIR_CHANGED');
 }
}
const trained=trainSelector(candidate.train,CANDIDATE_PAIR_FEATURES.length,2,{hidden:16,validation:candidate.validation});
const paths=['scripts/nara-faq-candidate-train.mjs','scripts/lib/nara-faq-pair-dataset.mjs',
 'lib/nara/faq-pair-candidate-features.mjs','lib/nara/faq-pair-features.mjs',
 'scripts/lib/nara-feature-audit.mjs','lib/nara/neural-selector-training.mjs','lib/nara/neural-selector.mjs',
 'lib/nara/site-retrieval-v2.mjs','lib/nara/faq-normalization.mjs','lib/nara/faq-audience.mjs',
 'lib/nara/question-evidence-requirements.mjs','lib/nara/site-brain.mjs','lib/nara/learned-lexicon.mjs',
 'lib/nara/neural-network.mjs','lib/nara/neural-features.mjs','scripts/lib/nara-neural-dataset.mjs'];
const artifact={version:'nara-faq-structure-experiment-v1',featureSchema:CANDIDATE_PAIR_SCHEMA,
 featureNames:CANDIDATE_PAIR_FEATURES,owner:'Garciloga',model:trained.model,weightsHash:hash(trained.model.weights),sources:candidate.sources,
 provenance:{corpusHash:candidate.corpusHash,datasetHash:hash({train:candidate.train,validation:candidate.validation}),
  baselineDatasetHash:hash({train:baseline.train,validation:baseline.validation}),
  trainQueryHashes:candidate.trainQueryHashes,validationQueryHashes:candidate.validationQueryHashes,
  trainGroups:candidate.trainGroups,validationGroups:candidate.validationGroups,config:trained.config,
  implementationHashes:Object.fromEntries(await Promise.all(paths.map(async p=>[p,hash(await readFile(p,'utf8'))])))},
 metrics:{trainingBefore:trained.before,trainingAfter:trained.after,selectedEpoch:trained.bestEpoch,history:trained.history,steps:trained.steps},
 representation:{baseline:auditFeatureRepresentation({...baseline,dimensions:12}),candidate:auditFeatureRepresentation({...candidate,dimensions:CANDIDATE_PAIR_FEATURES.length})},
 restrictions:{generative:false,privateData:false,autoPublish:false,runtimeIntegrated:false,productionApproved:false,liveWebsiteVerified:false}};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/faq-structure-candidate.json',JSON.stringify(artifact)+'\n',{mode:0o600});
console.log(JSON.stringify({weightsHash:artifact.weightsHash,parameters:artifact.model.weights.length,metrics:artifact.metrics,representation:artifact.representation,applied:false},null,2));
