#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {makeFaqPairDataset} from './lib/nara-faq-pair-dataset.mjs';
import {publicQuestionVariants} from './lib/nara-public-query-variants.mjs';
import {candidateFaqPairFeatures} from '../lib/nara/faq-pair-candidate-features.mjs';
import {proveTrainingPair} from './lib/nara-pair-provenance.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
const evidence=JSON.parse(await readFile('docs/nara/query-conflicts-evidence.json','utf8'));
const conflicts=new Set(evidence.train.conflicts.map(c=>c.featureHash)),events=[];
const data=makeFaqPairDataset({encodePair:candidateFaqPairFeatures,queryVariants:publicQuestionVariants,
 onPair:e=>{if(e.partition==='train'&&conflicts.has(e.featureHash))events.push(e);}});
if(data.corpusHash!==evidence.corpusHash||hash({train:data.train,validation:data.validation})!==evidence.expandedDatasetHash)throw Error('PAIR_PROOF_DATASET_CHANGED');
const proofs=new Map();
for(const e of events){const proof=proveTrainingPair(e,data),key=hash(proof),entry=proofs.get(key)??{...proof,count:0};entry.count++;proofs.set(key,entry);}
const pairs=[...proofs.values()];
for(const c of evidence.train.conflicts){
 const labels=[0,0];for(const p of pairs)if(p.featureHash===c.featureHash)labels[p.label]+=p.count;
 if(hash(labels)!==hash(c.labels))throw Error('PAIR_PROOF_FREQUENCY_MISMATCH');
}
const paths=['scripts/nara-pair-provenance.mjs','scripts/lib/nara-pair-provenance.mjs','scripts/lib/nara-faq-pair-dataset.mjs','lib/nara/faq-pair-candidate-features.mjs','lib/nara/question-memory.mjs','lib/nara/memory-vocabulary.mjs'];
const report={version:'nara-training-pair-provenance-v1',corpusHash:data.corpusHash,datasetHash:evidence.expandedDatasetHash,
 observedRows:events.length,uniquePairs:pairs.length,negativeRows:pairs.filter(p=>p.label===0).reduce((n,p)=>n+p.count,0),
 positiveRows:pairs.filter(p=>p.label===1).reduce((n,p)=>n+p.count,0),pairs,
 implementationHashes:Object.fromEntries(await Promise.all(paths.map(async p=>[p,hash(await readFile(p,'utf8'))]))),
 trainingPerformed:false,labelsChanged:false,rowsRemoved:0,runtimeIntegrated:false,productionApproved:false};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/pair-provenance.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,pairs:undefined},null,2));
