#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
import {auditCoverage} from './lib/nara-coverage-audit.mjs';
const review=process.argv.includes('--review');
const pairPath=process.argv.find(a=>a.startsWith('--pair-ranker='))?.slice(14);
if(pairPath&&!review)throw Error('PAIR_REVIEW_REQUIRES_REVIEW_MODE');
const authorPath=process.argv.find(a=>a.startsWith('--author-assessments='))?.slice(21);
if(authorPath&&!review)throw Error('AUTHOR_ASSESSMENTS_REQUIRE_REVIEW_MODE');
const compareProposals=process.argv.includes('--compare-proposals');
if(compareProposals&&(!review||!authorPath))throw Error('PROPOSAL_COMPARISON_REQUIRES_AUTHOR_REVIEW');
const artifact=JSON.parse(await readFile('.cache/nara-neural/selector-candidate.json','utf8'));
const paths=['docs/nara/neural-challenge-v1.json','docs/nara/neural-review-challenge-v1.json',...(review?['docs/nara/neural-faq-transfer-v1.json']:[])];
const texts=await Promise.all(paths.map(p=>readFile(p,'utf8')));
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const input={artifact,...publicNeuralCorpus(),records,fixtures:texts.map(JSON.parse)};
let report,proposalComparison=null;
if(review){
 const {auditExcerptReview,renderExcerptReview}=await import('./lib/nara-excerpt-review.mjs');
 const supplement=JSON.parse(await readFile('.cache/nara-neural/selector-semantic.json','utf8'));
 const pairArtifact=pairPath?JSON.parse(await readFile(pairPath,'utf8')):null;
 if(pairArtifact)for(const [path,expected] of Object.entries(pairArtifact.provenance.implementationHashes)){
  if(hash(await readFile(path,'utf8'))!==expected)throw Error('REVIEW_PAIR_IMPLEMENTATION_CHANGED');
 }
 report=auditExcerptReview({...input,supplement,pairArtifact});
 if(authorPath){
  const {readAuthorAssessmentLedger,attachAuthorAssessments}=await import('./lib/nara-author-review.mjs');
  const ledger=await readAuthorAssessmentLedger(authorPath);
  report=await attachAuthorAssessments(report,ledger);
  if(compareProposals){
   const {compareAuthorProposals,renderProposalComparison}=await import('./lib/nara-proposal-comparison.mjs');
   const regression=JSON.parse(await readFile('docs/nara/usage-guide-questions.json','utf8'));
   const frozenReference=JSON.parse(await readFile('docs/nara/faq-audience-reference-v1.json','utf8'));
   proposalComparison=await compareAuthorProposals(report,ledger,{pages:input.pages,regressionQuestions:regression.cases.map(r=>r.question),frozenReference});
   await mkdir('.cache/nara-neural',{recursive:true});
   await writeFile('.cache/nara-neural/proposal-comparison.json',JSON.stringify(proposalComparison,null,2)+'\n');
   await writeFile('.cache/nara-neural/proposal-comparison.md',renderProposalComparison(proposalComparison));
  }
 }
 await mkdir('.cache/nara-neural',{recursive:true});
 await writeFile('.cache/nara-neural/excerpt-review.md',renderExcerptReview(report));
}else report=auditCoverage(input);
report.inputs=paths.map((path,i)=>({path,sha256:hash(texts[i])}));
if(review)report.implementationHashes=Object.fromEntries(await Promise.all([
 'scripts/lib/nara-coverage-audit.mjs','scripts/lib/nara-excerpt-review.mjs','lib/nara/neural-faq-rescue.mjs',
 'lib/nara/faq-field-equivalence.mjs','lib/nara/faq-evaluation-evidence.mjs','lib/nara/faq-pair-ranker.mjs','lib/nara/faq-pair-features.mjs',
 ...(authorPath?['scripts/lib/nara-author-review.mjs']:[]),
 ...(compareProposals?['scripts/lib/nara-proposal-comparison.mjs']:[])
].map(async path=>[path,hash(await readFile(path,'utf8'))])));
report.implementationHash=hash(await readFile(review?'scripts/lib/nara-excerpt-review.mjs':'scripts/lib/nara-coverage-audit.mjs','utf8'));
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile(review?'.cache/nara-neural/excerpt-review.json':'.cache/nara-neural/coverage-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined,proposalComparison:proposalComparison?{...proposalComparison,changes:undefined}:undefined},null,2));
