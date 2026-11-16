#!/usr/bin/env node
/**
 * Local, read-only coverage probe against the currently authored public guides.
 * A retrieved excerpt is NOT a correctness label. Human review is mandatory.
 * No user data, network, Supabase, model promotion or production mutation.
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {usageGuides,usageGuideText} from '../lib/public-usage-guides.ts';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';

const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const pages=usageGuides.map(g=>({
 url:'https://garciloga.com/guias/'+g.slug,title:g.title+' · Garciloga',text:usageGuideText(g)
}));
const results=[];
for(const c of bank.cases){
 const answer=siteAnswerTrained(pages,c.question);
 results.push({
  id:c.id,categoryId:c.categoryId,question:c.question,
  retrievalStatus:answer.status,sourceUrl:answer.sources?.[0]?.url??null,
  reviewed:false,answerCorrect:null
 });
}
const grouped=bank.categories.map(cat=>{
 const rows=results.filter(r=>r.categoryId===cat.id);
 return {categoryId:cat.id,name:cat.name,total:rows.length,
  excerptsFound:rows.filter(r=>r.retrievalStatus==='grounded_excerpt').length,
  abstained:rows.filter(r=>r.retrievalStatus!=='grounded_excerpt').length};
});
const evidenceCount=results.filter(r=>r.retrievalStatus==='grounded_excerpt').length;
const report={
 generatedBy:'nara-customer-question-coverage',basis:'local public guide source code',
 interpretation:'Retrieval counts do not measure correct answers, live deployment, or factual support.',
 total:results.length,evidenceCandidates:evidenceCount,abstentions:results.length-evidenceCount,
 verifiedCorrect:0,humanReviewed:0,liveWebsiteVerified:false,
 categories:grouped,results
};
const destination=new URL('../.cache/nara-customer-question-coverage.json',import.meta.url);
mkdirSync(new URL('../.cache/',import.meta.url),{recursive:true});
writeFileSync(destination,JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({total:report.total,evidenceCandidates:report.evidenceCandidates,
 abstentions:report.abstentions,humanReviewed:0,correctnessUnverified:true,
 report:'.cache/nara-customer-question-coverage.json'},null,2));
