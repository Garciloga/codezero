#!/usr/bin/env node
/**
 * Offline QA against committed public guides. A quote found in a guide is
 * NOT proof of relevance, correctness or publication on garciloga.com.
 * No database/network/tenant data, no model activation or feature flags.
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {usageGuides,usageGuideText} from '../lib/public-usage-guides.ts';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {findVerifiedFaqIntent} from '../lib/nara/faq-intent-disambiguation.mjs';
import {knownMismatchedQuestionSources} from '../lib/nara/known-mismatched-question-sources.mjs';
import {compareCustomerCoverage} from './lib/nara-customer-coverage-delta.mjs';
import {publicOnlyQuestionSafe} from '../lib/nara/site-question-scope.mjs';
import {triageCustomerQuestion,summarizeCustomerTriage,triageCsv} from './lib/nara-customer-triage.mjs';
import {makeReviewRecord,reviewCsv} from './lib/nara-customer-evidence.mjs';

const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
if(bank.cases?.length!==1000||bank.categories?.length!==50)
 throw Error('CUSTOMER_QUESTION_BANK_INCOMPLETE');

const pages=usageGuides.map(g=>({
 url:'https://garciloga.com/guias/'+g.slug,title:g.title+' · Garciloga',text:usageGuideText(g)
}));
const curatedMismatchById=new Map(knownMismatchedQuestionSources.map(({id,sourceUrl,reason})=>[id,{sourceUrl,reason}]));
const results=[];
const triageRows=[];
for(const item of bank.cases){
 const answer=siteAnswerTrained(pages,item.question);
 const row=makeReviewRecord(item,answer,pages);
 const curated=curatedMismatchById.get(item.id);
 if(curated){
  if(answer.status==='grounded_excerpt'&&answer.sources?.some(s=>s.url===curated.sourceUrl))
   throw Error('CURATED_MISMATCH_STILL_CITED:'+item.id);
  row.curatedRejectedSource=curated.sourceUrl;
  row.curatedMismatchReason=curated.reason;
 }else{
  row.curatedRejectedSource=null;
  row.curatedMismatchReason=null;
 }
 const routed=findVerifiedFaqIntent(pages,item.question);
 row.routeRuleId=routed?.ruleId??null;
 results.push(row);
 triageRows.push(triageCustomerQuestion(item,answer,usageGuides,publicOnlyQuestionSafe));
}
const priorTriage=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-1000-triage-20261116.json',import.meta.url),'utf8'));
const exactAlignment=JSON.parse(readFileSync(
 new URL('../docs/nara/NARA_1000_BLOCK21_EXACT_FAQ_ALIGNMENT.json',import.meta.url),'utf8'));
const exactFaqById=new Map(exactAlignment.rows.map(item=>{
 const guide=usageGuides.find(g=>g.slug===item.guideSlug);
 const faq=guide?.faqs.find(f=>f.q===item.faqQuestion);
 if(!faq)throw Error('BLOCK21_EXACT_FAQ_SOURCE_MISSING:'+item.id);
 return [item.id,{slug:guide.slug,q:faq.q,a:faq.a}];
}));
const delta=compareCustomerCoverage({
 bank,baseline:priorTriage,current:results,
 exactFaqRows:exactAlignment.rows,
 knownMismatches:knownMismatchedQuestionSources,
 faqByQuestion:exactFaqById
});
delta.evaluatedCommit=process.env.GITHUB_SHA??null;
delta.generatedAt=new Date().toISOString();
delta.guideCount=usageGuides.length;
delta.faqCount=usageGuides.reduce((n,g)=>n+g.faqs.length,0);

const sorted=[...results].sort((a,b)=>a.reviewPriority-b.reviewPriority||a.id-b.id);
const grouped=bank.categories.map(cat=>{
 const rows=results.filter(r=>r.categoryId===cat.id);
 return {categoryId:cat.id,name:cat.name,total:rows.length,
  candidateExcerpts:rows.filter(r=>r.retrievalStatus==='grounded_excerpt').length,
  abstentions:rows.filter(r=>r.retrievalStatus!=='grounded_excerpt').length,
  integrityProblems:rows.filter(r=>!['verbatim_source_match','not_applicable'].includes(r.sourceIntegrity)).length,
  humanReviewed:0,verifiedCorrect:0};
});
const evidenceCount=results.filter(r=>r.retrievalStatus==='grounded_excerpt').length;
const integrityProblems=results.filter(r=>!['verbatim_source_match','not_applicable'].includes(r.sourceIntegrity));
const routedCases=results.filter(row=>row.routeRuleId!==null);
const report={
 schemaVersion:5,generatedBy:'nara-customer-question-coverage',
 commit:process.env.GITHUB_SHA??null,
 basis:'local public guide source code, NOT live garciloga.com',
 interpretation:'A source match is not a correct answer. All 1000 questions require human evaluation.',
 total:results.length,evidenceCandidates:evidenceCount,
 abstentions:results.length-evidenceCount,integrityProblems:integrityProblems.length,
 routedCount:routedCases.length,routedCases:routedCases.map(({id,categoryId,routeRuleId})=>({id,categoryId,routeRuleId})),
 curatedSourceMismatchCount:curatedMismatchById.size,
 curatedSourceMismatchIds:[...curatedMismatchById.keys()],
 verifiedCorrect:0,humanReviewed:0,liveWebsiteVerified:false,
 reviewLabels:['correct_with_public_evidence','incorrect_or_misleading','wrong_source',
  'unanswered_with_available_evidence','unsupported_feature','needs_follow_up'],
 categories:grouped,results:sorted
};
const triageSummary=summarizeCustomerTriage(triageRows,bank.categories);
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
writeFileSync(new URL('nara-customer-question-coverage.json',cache),
 JSON.stringify(report,null,2)+'\n',{mode:0o600});
writeFileSync(new URL('nara-customer-question-coverage-delta.json',cache),
 JSON.stringify(delta,null,2)+'\n',{mode:0o600});
writeFileSync(new URL('nara-customer-question-review.csv',cache),
 reviewCsv(sorted),{mode:0o600});
writeFileSync(new URL('nara-customer-question-triage.json',cache),
 JSON.stringify({summary:triageSummary,rows:triageRows},null,2)+'\n',{mode:0o600});
writeFileSync(new URL('nara-customer-question-triage.csv',cache),
 triageCsv(triageRows),{mode:0o600});
console.log(JSON.stringify({
 total:report.total,evidenceCandidates:report.evidenceCandidates,
 abstentions:report.abstentions,integrityProblems:report.integrityProblems,
 routedCount:report.routedCount,curatedSourceMismatchCount:report.curatedSourceMismatchCount,
 triageCounts:triageSummary.counts,
 previousCandidates:delta.totals.oldCandidates,
 newCandidates:delta.totals.newCandidates,
 newlyCited:delta.totals.newlyCited,
 lostCitations:delta.totals.lostCitations,
 exactFaqRetrieval:delta.exactFaq.summary,
 sourceIntegrityFailures:delta.totals.sourceIntegrityFailures,
 unsafeKnownSourcePairs:delta.totals.unsafeKnownSourcePairs,
 humanReviewed:0,verifiedCorrect:0,liveWebsiteVerified:false,
 outputs:['.cache/nara-customer-question-coverage.json',
  '.cache/nara-customer-question-coverage-delta.json',
  '.cache/nara-customer-question-review.csv',
  '.cache/nara-customer-question-triage.json',
  '.cache/nara-customer-question-triage.csv']
},null,2));
// A regression alarm for missing/unsupported citations, not a correctness claim.
// Quality issues require review and must never be promoted automatically.
if(integrityProblems.length||delta.blockedForReview||
 delta.exactFaq.summary.quoted_expected_faq!==delta.exactFaq.total)
 process.exitCode=2;
