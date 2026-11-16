#!/usr/bin/env node
// Offline only: no env credentials, database, fetch, private memory or external weights.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeNeuralDataset,hash} from './lib/nara-neural-dataset.mjs';
import {trainNetwork,pairMetrics} from '../lib/nara/neural-training.mjs';
import {FEATURE_NAMES} from '../lib/nara/neural-features.mjs';
import {initializeNetwork,PARAMETERS} from '../lib/nara/neural-network.mjs';
const outputArg=process.argv.find(a=>a.startsWith('--output='));
const output=resolve(outputArg?outputArg.slice(9):'.cache/nara-neural-candidate.json');
if(!output.endsWith('.json'))throw Error('MODEL_OUTPUT_MUST_BE_JSON');
const inside=relative(fileURLToPath(new URL('../',import.meta.url)),output);
if(!isAbsolute(inside)&&inside!=='..'&&!inside.startsWith('..'+sep)&&!inside.startsWith('.cache'+sep))
  throw Error('TRAINING_CANNOT_OVERWRITE_REVIEWED_REPOSITORY_FILES');
const data=makeNeuralDataset();
const trained=trainNetwork(data.train);
const artifact={
  id:'garciloga-neural-ranker-v1',task:'public-source-pairwise-ranking',owner:'Garciloga',
  model:trained.model,featureNames:FEATURE_NAMES,parameterCount:PARAMETERS,
  provenance:{dataset:'reviewed-public-usage-guides-in-repository',liveWebsiteVerified:false,
    corpusHash:data.corpusHash,sources:data.sources,
    trainQueryHashes:data.trainQuestions.map(hash),validationQueryHashes:data.validationQuestions.map(hash),
    datasetHash:hash({train:data.train,validation:data.validation}),config:trained.config,
    trainingImplementationHash:hash(await (await import('node:fs/promises')).readFile(new URL('../lib/nara/neural-training.mjs',import.meta.url),'utf8'))},
  metrics:{trainingBefore:trained.before,trainingAfter:trained.after,
    validationBefore:pairMetrics(initializeNetwork(),data.validation),validationAfter:pairMetrics(trained.model,data.validation),steps:trained.steps},
  restrictions:{generative:false,privateData:false,autoPublish:false,productionApproved:false}
};
artifact.weightsHash=hash(artifact.model.weights);
await mkdir(resolve(output,'..'),{recursive:true});
await writeFile(output,JSON.stringify(artifact,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({output,parameters:PARAMETERS,weightsHash:artifact.weightsHash,metrics:artifact.metrics,applied:false},null,2));
