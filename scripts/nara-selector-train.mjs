#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,sep,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeSelectorDataset} from './lib/nara-selector-dataset.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
import {trainSelector,selectorMetrics} from '../lib/nara/neural-selector-training.mjs';
import {SELECTOR_VERSION} from '../lib/nara/neural-selector.mjs';
const argument=process.argv.find(a=>a.startsWith('--output='));
const output=resolve(argument?argument.slice(9):'.cache/nara-neural/selector-candidate.json');
const inside=relative(fileURLToPath(new URL('../',import.meta.url)),output);
if(!output.endsWith('.json')||!isAbsolute(inside)&&inside!=='..'&&!inside.startsWith('..'+sep)&&!inside.startsWith('.cache'+sep))
  throw Error('SELECTOR_CANNOT_OVERWRITE_REVIEWED_FILES');
const data=makeSelectorDataset();
const trained=trainSelector(data.train,data.vocabulary.terms.length,data.sources.length,{validation:data.validation});
const artifact={version:SELECTOR_VERSION,id:'garciloga-neural-source-selector-v1-candidate',owner:'Garciloga',
  model:trained.model,vocabulary:data.vocabulary,sources:data.sources,
  provenance:{corpusHash:data.corpusHash,trainQueryHashes:data.trainQueryHashes,validationQueryHashes:data.validationQueryHashes,
    datasetHash:hash({train:data.train.map(r=>[r.text,r.label,r.group]),validation:data.validation.map(r=>[r.text,r.label,r.group])}),config:trained.config,
    implementationHashes:Object.fromEntries(await Promise.all([
      '../lib/nara/neural-selector.mjs','../lib/nara/neural-selector-training.mjs','./lib/nara-selector-dataset.mjs'
    ].map(async path=>[path,hash(await readFile(new URL(path,import.meta.url),'utf8'))])))},
  metrics:{before:trained.before,after:trained.after,validation:selectorMetrics(trained.model,data.validation),steps:trained.steps,
    selectedEpoch:trained.bestEpoch,validationHistory:trained.history},
  restrictions:{generative:false,privateData:false,autoPublish:false,productionApproved:false,runtimeIntegrated:false,liveWebsiteVerified:false}};
artifact.weightsHash=hash(artifact.model.weights);
await mkdir(resolve(output,'..'),{recursive:true});
await writeFile(output,JSON.stringify(artifact)+'\n',{mode:0o600});
console.log(JSON.stringify({output,parameters:artifact.model.weights.length,weightsHash:artifact.weightsHash,metrics:artifact.metrics,applied:false},null,2));
