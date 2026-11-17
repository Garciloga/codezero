#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {evaluateActionContrast} from './lib/nara-action-contrast.mjs';
import {hash} from './lib/nara-neural-dataset.mjs';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const report=evaluateActionContrast(await read('docs/nara/action-review-contrast-v1.json'),await read('docs/nara/action-review-rules-v1.json'),await read('docs/nara/pair-provenance-evidence.json'));
report.implementationHashes=Object.fromEntries(await Promise.all(['scripts/lib/nara-action-review.mjs','scripts/lib/nara-action-contrast.mjs','scripts/nara-action-contrast.mjs'].map(async p=>[p,hash(await readFile(p,'utf8'))])));
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/action-contrast.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined},null,2));
if(report.passed!==report.cases)process.exitCode=2;
