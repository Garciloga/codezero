#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
import {diagnoseStructureCases} from './lib/nara-structure-diagnostics.mjs';
const artifact=JSON.parse(await readFile('.cache/nara-neural/faq-structure-candidate.json','utf8'));
for(const [path,expected] of Object.entries(artifact.provenance.implementationHashes))
 if(hash(await readFile(path,'utf8'))!==expected)throw Error('DIAGNOSTIC_IMPLEMENTATION_CHANGED');
const paths=['docs/nara/neural-challenge-v1.json','docs/nara/neural-review-challenge-v1.json','docs/nara/neural-faq-transfer-v1.json'];
const fixtures=await Promise.all(paths.map(async path=>({path,text:await readFile(path,'utf8')})));
const cases=fixtures.flatMap(f=>JSON.parse(f.text).cases);
const {pages,corpusHash}=publicNeuralCorpus();
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const report={...diagnoseStructureCases(artifact,pages,records,cases),corpusHash,
 inputs:fixtures.map(f=>({path:f.path,sha256:hash(f.text)})),
 implementationHashes:Object.fromEntries(await Promise.all(['scripts/nara-structure-diagnostics.mjs','scripts/lib/nara-structure-diagnostics.mjs','lib/nara/faq-pair-ranker.mjs','lib/nara/faq-structure-adapter.mjs'].map(async path=>[path,hash(await readFile(path,'utf8'))])))};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/structure-diagnostics.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined},null,2));
