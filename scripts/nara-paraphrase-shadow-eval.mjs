#!/usr/bin/env node
/**
 * Diagnostic shadow set for generalization checks.
 * Not blind, not human-reviewed, not training material and not a product gate.
 * Contains paraphrases different from both the 1000 question bank and the
 * 24 development-challenge examples. Do not tune routing based on this report.
 */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {usageGuides,usageGuideText} from '../lib/public-usage-guides.ts';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {auditVerbatim} from './lib/nara-customer-evidence.mjs';

const suite=JSON.parse(readFileSync(
 new URL('../docs/nara/paraphrase-shadow-v1.json',import.meta.url),'utf8'));
const guides=new Map(usageGuides.map(g=>[g.slug,g]));
const pages=usageGuides.map(g=>({
 url:'https://garciloga.com/guias/'+g.slug,
 title:g.title+' · Garciloga',text:usageGuideText(g)
}));
const results=suite.cases.map(item=>{
 const expected=guides.get(item.guide);
 if(!expected?.faqs?.[item.faqIndex])throw Error('SHADOW_FAQ_MISSING_'+item.id);
 const answer=siteAnswerTrained(pages,item.question);
 const expectedUrl='https://garciloga.com/guias/'+item.guide;
 const sourceMatched=answer.status==='grounded_excerpt'&&
  answer.sources?.[0]?.url===expectedUrl;
 const faq=expected.faqs[item.faqIndex];
 const exactFaqMatched=sourceMatched&&
  answer.answer.includes(faq.q+' '+faq.a);
 const provenance=auditVerbatim(answer,pages);
 return {
  id:item.id,question:item.question,expectedGuide:item.guide,
  expectedFaqIndex:item.faqIndex,
  status:answer.status,selectedSource:answer.sources?.[0]?.url??null,
  sourceMatched,exactFaqMatched,sourceIntegrity:provenance.status
 };
});
const summary={
 total:results.length,
 expectedSourceMatched:results.filter(r=>r.sourceMatched).length,
 expectedFaqMatched:results.filter(r=>r.exactFaqMatched).length,
 wrongSource:results.filter(r=>r.status==='grounded_excerpt'&&!r.sourceMatched).length,
 abstentions:results.filter(r=>r.status!=='grounded_excerpt').length,
 integrityFailures:results.filter(r=>r.status==='grounded_excerpt'&&
  r.sourceIntegrity!=='verbatim_source_match').length,
 independentHumanReviewed:0,notBlind:true,usedForTraining:false,
 trustedProductionSignal:false,
 interpretation:'Author-generated shadow variations. Not blind or independently reviewed; passage presence is not end-to-end answer correctness.'
};
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
writeFileSync(new URL('nara-paraphrase-shadow-report.json',cache),
 JSON.stringify({summary,results},null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(summary,null,2));
if(process.argv.includes('--strict')&&summary.expectedFaqMatched!==summary.total)
 process.exitCode=2;
