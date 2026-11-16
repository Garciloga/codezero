#!/usr/bin/env node
// Experimental FAQ relevance model, reusing Garciloga's own MLP/Adam trainer.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,sep,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeFaqPairDataset} from './lib/nara-faq-pair-dataset.mjs';
import {FAQ_PAIR_SCHEMA,FAQ_PAIR_FEATURES} from '../lib/nara/faq-pair-features.mjs';
import {trainSelector} from '../lib/nara/neural-selector-training.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
const output=resolve(process.argv.find(a=>a.startsWith('--output='))?.slice(9)??'.cache/nara-neural/faq-pair-candidate.json');
const inside=relative(fileURLToPath(new URL('../',import.meta.url)),output);
if(!output.endsWith('.json')||!isAbsolute(inside)&&inside!=='..'&&!inside.startsWith('..'+sep)&&!inside.startsWith('.cache'+sep))throw Error('FAQ_PAIR_CANNOT_OVERWRITE_REVIEWED_FILES');
if(['selector-candidate.json','selector-semantic.json','selector-regularized.json'].some(name=>output===resolve('.cache/nara-neural/'+name)))throw Error('FAQ_PAIR_CANNOT_OVERWRITE_SELECTOR');
const data=makeFaqPairDataset();
const trained=trainSelector(data.train,FAQ_PAIR_FEATURES.length,2,{hidden:16,validation:data.validation});
const paths=['lib/nara/faq-pair-features.mjs','scripts/lib/nara-faq-pair-dataset.mjs',
 'lib/nara/neural-selector-training.mjs','lib/nara/neural-selector.mjs','lib/nara/faq-normalization.mjs',
 'lib/nara/faq-audience.mjs','lib/nara/question-evidence-requirements.mjs','lib/nara/faq-intent.mjs',
 'lib/nara/site-retrieval-v2.mjs','lib/nara/site-brain.mjs','lib/nara/learned-lexicon.mjs',
 'lib/nara/neural-network.mjs','scripts/lib/nara-neural-dataset.mjs','scripts/nara-faq-pair-train.mjs'];
const artifact={version:'nara-faq-pair-ranker-v1',id:'garciloga-faq-relevance-candidate',owner:'Garciloga',
 featureSchema:FAQ_PAIR_SCHEMA,featureNames:FAQ_PAIR_FEATURES,model:trained.model,weightsHash:hash(trained.model.weights),sources:data.sources,
 provenance:{corpusHash:data.corpusHash,trainQueryHashes:data.trainQueryHashes,validationQueryHashes:data.validationQueryHashes,
  trainGroups:data.trainGroups,validationGroups:data.validationGroups,datasetHash:hash({train:data.train,validation:data.validation}),config:trained.config,
  implementationHashes:Object.fromEntries(await Promise.all(paths.map(async path=>[path,hash(await readFile(path,'utf8'))])))},
 metrics:{trainingBefore:trained.before,trainingAfter:trained.after,selectedEpoch:trained.bestEpoch,history:trained.history,steps:trained.steps},
 restrictions:{generative:false,privateData:false,autoPublish:false,runtimeIntegrated:false,productionApproved:false,liveWebsiteVerified:false}};
await mkdir(resolve(output,'..'),{recursive:true});await writeFile(output,JSON.stringify(artifact)+'\n',{mode:0o600});
console.log(JSON.stringify({output,weightsHash:artifact.weightsHash,parameters:artifact.model.weights.length,metrics:artifact.metrics,applied:false},null,2));
