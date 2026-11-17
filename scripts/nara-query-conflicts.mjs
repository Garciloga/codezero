#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {makeFaqPairDataset} from './lib/nara-faq-pair-dataset.mjs';
import {publicQuestionVariants,QUERY_VARIANT_RECIPE} from './lib/nara-public-query-variants.mjs';
import {candidateFaqPairFeatures} from '../lib/nara/faq-pair-candidate-features.mjs';
import {explainConflictOrigins} from './lib/nara-conflict-origins.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
const base=makeFaqPairDataset({encodePair:candidateFaqPairFeatures});
const expanded=makeFaqPairDataset({encodePair:candidateFaqPairFeatures,queryVariants:publicQuestionVariants});
const names=['greeting','help_request','courtesy','thanks'];
const recipes=names.map((name,i)=>({name,data:makeFaqPairDataset({encodePair:candidateFaqPairFeatures,queryVariants:q=>{
 const variants=publicQuestionVariants(q);
 if(variants.length!==0&&variants.length!==4)throw Error('CONFLICT_VARIANT_RECIPE_CHANGED');
 return variants.length?[variants[i]]:[];
}})}));
const targetGroups={};
for(const f of base.records){const group=hash(normalizeText(f.question));(targetGroups[group]??=[]).push({url:f.url,faqIndex:f.faqIndex,question:f.question});}
const train=explainConflictOrigins({base:base.train,expanded:expanded.train,recipes:recipes.map(r=>({name:r.name,rows:r.data.train}))});
const validation=explainConflictOrigins({base:base.validation,expanded:expanded.validation,recipes:recipes.map(r=>({name:r.name,rows:r.data.validation}))});
const conflictGroups=new Set([...train.conflicts,...validation.conflicts].flatMap(c=>c.origins.map(o=>o.targetFaqGroup)));
const paths=['scripts/nara-query-conflicts.mjs','scripts/lib/nara-conflict-origins.mjs','scripts/lib/nara-faq-pair-dataset.mjs','scripts/lib/nara-public-query-variants.mjs','lib/nara/faq-pair-candidate-features.mjs'];
const report={version:'nara-query-conflicts-v1',corpusHash:base.corpusHash,recipe:QUERY_VARIANT_RECIPE,
 baseDatasetHash:hash({train:base.train,validation:base.validation}),expandedDatasetHash:hash({train:expanded.train,validation:expanded.validation}),
 train,validation,targetFaqs:Object.fromEntries([...conflictGroups].sort().map(g=>[g,targetGroups[g]])),
 implementationHashes:Object.fromEntries(await Promise.all(paths.map(async p=>[p,hash(await readFile(p,'utf8'))]))),
 runtimeIntegrated:false,productionApproved:false};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/query-conflicts.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({train:{contradictoryVectors:train.contradictoryVectors,minimumErrors:train.minimumErrors},validation:{contradictoryVectors:validation.contradictoryVectors},exactReconstruction:train.exactReconstruction&&validation.exactReconstruction,trainingPerformed:false},null,2));
