#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,sep,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {augmentSelectorVectors} from './lib/nara-selector-augmentation.mjs';
import {makeSelectorDataset} from './lib/nara-selector-dataset.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
import {trainSelector,selectorMetrics} from '../lib/nara/neural-selector-training.mjs';
import {SELECTOR_VERSION} from '../lib/nara/neural-selector.mjs';
const semantic=process.argv.includes('--semantic');
const regularized=process.argv.includes('--regularized');
if(semantic&&regularized)throw Error('CONFLICTING_SELECTOR_RECIPES');
const argument=process.argv.find(a=>a.startsWith('--output='));
const output=resolve(argument?argument.slice(9):semantic?'.cache/nara-neural/selector-semantic.json':regularized?'.cache/nara-neural/selector-regularized.json':'.cache/nara-neural/selector-candidate.json');
const inside=relative(fileURLToPath(new URL('../',import.meta.url)),output);
if(!output.endsWith('.json')||!isAbsolute(inside)&&inside!=='..'&&!inside.startsWith('..'+sep)&&!inside.startsWith('.cache'+sep))
  throw Error('SELECTOR_CANNOT_OVERWRITE_REVIEWED_FILES');
if((regularized||semantic)&&output===resolve('.cache/nara-neural/selector-candidate.json'))throw Error('SELECTOR_CANNOT_OVERWRITE_REFERENCE_CANDIDATE');
const data=semantic?(await import('./lib/nara-selector-semantic-dataset.mjs')).makeSemanticSelectorDataset():makeSelectorDataset(),augmentation={seed:717,copies:2,dropRate:0.35};
const rows=regularized?augmentSelectorVectors(data.train,augmentation):data.train;
const trained=trainSelector(rows,data.vocabulary.terms.length,data.sources.length,{validation:data.validation});
const artifact={version:SELECTOR_VERSION,id:semantic?'garciloga-neural-source-selector-semantic-candidate':regularized?'garciloga-neural-source-selector-regularized-candidate':'garciloga-neural-source-selector-v1-candidate',owner:'Garciloga',
  model:trained.model,vocabulary:data.vocabulary,sources:data.sources,
  provenance:{corpusHash:data.corpusHash,trainQueryHashes:data.trainQueryHashes,validationQueryHashes:data.validationQueryHashes,
    datasetHash:hash({train:rows.map(r=>regularized||semantic?[r.text,r.label,r.group,r.vector.values]:[r.text,r.label,r.group]),validation:data.validation.map(r=>[r.text,r.label,r.group])}),config:regularized?{...trained.config,augmentation}:trained.config,
    implementationHashes:Object.fromEntries(await Promise.all([
      '../lib/nara/neural-selector.mjs','../lib/nara/neural-selector-training.mjs','./lib/nara-selector-dataset.mjs',
      ...(semantic?['../lib/nara/selector-semantics.mjs','../lib/nara/faq-normalization.mjs','../lib/nara/faq-intent.mjs','../lib/nara/faq-audience.mjs','./lib/nara-selector-semantic-dataset.mjs','./nara-selector-train.mjs']:[]),
      ...(regularized?['./lib/nara-selector-augmentation.mjs','./nara-selector-train.mjs']:[])
    ].map(async path=>[path,hash(await readFile(new URL(path,import.meta.url),'utf8'))])))},
  metrics:{...(regularized?{originalTraining:selectorMetrics(trained.model,data.train)}:{}),before:trained.before,after:trained.after,validation:selectorMetrics(trained.model,data.validation),steps:trained.steps,
    selectedEpoch:trained.bestEpoch,validationHistory:trained.history},
  restrictions:{generative:false,privateData:false,autoPublish:false,productionApproved:false,runtimeIntegrated:false,liveWebsiteVerified:false}};
artifact.weightsHash=hash(artifact.model.weights);
await mkdir(resolve(output,'..'),{recursive:true});
await writeFile(output,JSON.stringify(artifact)+'\n',{mode:0o600});
console.log(JSON.stringify({output,parameters:artifact.model.weights.length,weightsHash:artifact.weightsHash,metrics:artifact.metrics,applied:false},null,2));
