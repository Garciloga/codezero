#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
import {auditCoverage} from './lib/nara-coverage-audit.mjs';
const artifact=JSON.parse(await readFile('.cache/nara-neural/selector-candidate.json','utf8'));
const paths=['docs/nara/neural-challenge-v1.json','docs/nara/neural-review-challenge-v1.json'];
const texts=await Promise.all(paths.map(p=>readFile(p,'utf8')));
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const report=auditCoverage({artifact,...publicNeuralCorpus(),records,fixtures:texts.map(JSON.parse)});
report.inputs=paths.map((path,i)=>({path,sha256:hash(texts[i])}));
report.implementationHash=hash(await readFile('scripts/lib/nara-coverage-audit.mjs','utf8'));
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/coverage-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined},null,2));
