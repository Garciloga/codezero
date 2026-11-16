#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {makeFaqPairDataset} from './lib/nara-faq-pair-dataset.mjs';
import {auditFeatureRepresentation} from './lib/nara-feature-audit.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
import {FAQ_PAIR_SCHEMA,FAQ_PAIR_FEATURES} from '../lib/nara/faq-pair-features.mjs';
const data=makeFaqPairDataset();
const trainGroups=new Set(data.trainGroups),trainQueries=new Set(data.trainQueryHashes);
if(data.validationGroups.some(g=>trainGroups.has(g))||data.validationQueryHashes.some(q=>trainQueries.has(q)))throw Error('FEATURE_AUDIT_PARTITION_OVERLAP');
const paths=['scripts/nara-faq-feature-audit.mjs','scripts/lib/nara-feature-audit.mjs','scripts/lib/nara-faq-pair-dataset.mjs','lib/nara/faq-pair-features.mjs'];
const report={...auditFeatureRepresentation({...data,dimensions:FAQ_PAIR_FEATURES.length}),
 featureSchema:FAQ_PAIR_SCHEMA,featureNames:FAQ_PAIR_FEATURES,corpusHash:data.corpusHash,
 datasetHash:hash({train:data.train,validation:data.validation}),
 partition:{sharedQueryHashes:0,sharedFaqGroups:0},
 implementationHashes:Object.fromEntries(await Promise.all(paths.map(async p=>[p,hash(await readFile(p,'utf8'))])))};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/faq-feature-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
