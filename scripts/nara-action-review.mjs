#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {readAuthorAssessmentLedger} from './lib/nara-author-review.mjs';
import {reviewSharedActions} from './lib/nara-action-review.mjs';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
const packet=JSON.parse(await readFile('docs/nara/pair-provenance-evidence.json','utf8'));
const ledger=await readAuthorAssessmentLedger('docs/nara/action-review-rules-v1.json');
const report=await reviewSharedActions(packet,ledger,publicNeuralCorpus());
report.implementationHashes=Object.fromEntries(await Promise.all(['scripts/nara-action-review.mjs','scripts/lib/nara-action-review.mjs','scripts/lib/nara-author-review.mjs'].map(async p=>[p,hash(await readFile(p,'utf8'))])));
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/action-review.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined},null,2));
