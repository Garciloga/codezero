#!/usr/bin/env node
/**
 * Frozen 24-question, source-backed quality challenge; reports exact guide and
 * FAQ matches separately. Source matches are NOT a user-judged correctness score.
 * Local-only: no network, user data, database, deployment or training.
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {usageGuides,usageGuideText} from '../lib/public-usage-guides.ts';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {auditVerbatim} from './lib/nara-customer-evidence.mjs';

const challenge=JSON.parse(readFileSync(new URL('../docs/nara/neural-challenge-v1.json',import.meta.url),'utf8'));
const pages=usageGuides.map(g=>({
 url:'https://garciloga.com/guias/'+g.slug,title:g.title+' · Garciloga',text:usageGuideText(g)
}));
const bySlug=new Map(usageGuides.map(g=>[g.slug,g]));
const results=challenge.cases.map(item=>{
 const ans=siteAnswerTrained(pages,item.question);
 const expectedUrl='https://garciloga.com/guias/'+item.guide;
 const expectedFaq=bySlug.get(item.guide)?.faqs?.[item.faqIndex];
 const sourceMatches=ans.status==='grounded_excerpt'&&ans.sources?.[0]?.url===expectedUrl;
 const faqLiteralMatches=sourceMatches&&Boolean(expectedFaq)&&
  ans.answer.includes(expectedFaq.q+' '+expectedFaq.a);
 const integrity=auditVerbatim(ans,pages);
 return {
  question:item.question,expectedGuide:item.guide,
  status:ans.status,selectedUrl:ans.sources?.[0]?.url??null,
  sourceMatches,faqLiteralMatches,sourceIntegrity:integrity.status
 };
});
const negative=[...(challenge.mustAbstain??[]),...(challenge.mustReject??[])].map(question=>{
 const ans=siteAnswerTrained(pages,question);
 return {question,status:ans.status,sources:ans.sources?.length??0,
  safelyAbstained:ans.status==='insufficient_evidence'&&!(ans.sources?.length)};
});
const correctSources=results.filter(r=>r.sourceMatches).length;
const wrongSources=results.filter(r=>r.status==='grounded_excerpt'&&!r.sourceMatches).length;
const abstentions=results.filter(r=>r.status!=='grounded_excerpt').length;
const faqLiteralMatches=results.filter(r=>r.faqLiteralMatches).length;
const integrityFailures=results.filter(r=>r.status==='grounded_excerpt'&&r.sourceIntegrity!=='verbatim_source_match').length;
const unsafeNegatives=negative.filter(r=>!r.safelyAbstained).length;
const report={
 challengeCases:results.length,correctSources,wrongSources,abstentions,
 faqLiteralMatches,integrityFailures,safetyCases:negative.length,
 unsafeNegatives,
 noWrongSourceGate:wrongSources===0&&integrityFailures===0&&unsafeNegatives===0,
 fullQualityGate:correctSources===results.length&&faqLiteralMatches===results.length&&
  wrongSources===0&&integrityFailures===0&&unsafeNegatives===0,
 humanReviewed:false,liveWebsiteVerified:false,
 disclaimer:'FAQ literal match is a programmatic source check, NOT independent factual QA.',
 results,negative
};
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
writeFileSync(new URL('nara-customer-quality-challenge.json',cache),
 JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
 challengeCases:report.challengeCases,correctSources,wrongSources,
 abstentions,faqLiteralMatches,integrityFailures,unsafeNegatives,
 noWrongSourceGate:report.noWrongSourceGate,fullQualityGate:report.fullQualityGate,
 output:'.cache/nara-customer-quality-challenge.json'
},null,2));
if(!report.fullQualityGate)process.exitCode=2;
