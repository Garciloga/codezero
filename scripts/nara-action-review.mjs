#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {readAuthorAssessmentLedger} from './lib/nara-author-review.mjs';
import {reviewSharedActions} from './lib/nara-action-review.mjs';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
const scan=process.argv.includes('--corpus'),forms=process.argv.includes('--forms');
if(scan&&forms)throw Error('CONFLICTING_REVIEW_MODES');
const corpus=publicNeuralCorpus();
let report;
if(forms){
 const {reviewFormContracts}=await import('./lib/nara-form-review.mjs');
 const ledger=await readAuthorAssessmentLedger('docs/nara/form-review-rules-v1.json');
 report=await reviewFormContracts(ledger,corpus);
}else{
 const packet=JSON.parse(await readFile('docs/nara/pair-provenance-evidence.json','utf8'));
 const ledger=await readAuthorAssessmentLedger('docs/nara/action-review-rules-v1.json');
 report=await reviewSharedActions(packet,ledger,corpus);
 if(scan){
  const {usageGuides}=await import('../lib/public-usage-guides.ts');
  const {scanCorpusActions}=await import('./lib/nara-action-corpus.mjs');
  const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,faqIndex,question:f.q,answer:f.a})));
  report=scanCorpusActions({...corpus,records},ledger.rules);
  report.rulesHash=hash(ledger);report.codeEvidenceRevalidated=true;
 }
}
report.implementationHashes=Object.fromEntries(await Promise.all(['scripts/nara-action-review.mjs','scripts/lib/nara-author-review.mjs',...(forms?['scripts/lib/nara-form-review.mjs']:['scripts/lib/nara-action-review.mjs',...(scan?['scripts/lib/nara-action-corpus.mjs']:[])])].map(async p=>[p,hash(await readFile(p,'utf8'))])));
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile(forms?'.cache/nara-neural/form-contract-review.json':scan?'.cache/nara-neural/action-corpus.json':'.cache/nara-neural/action-review.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined,groups:undefined},null,2));
