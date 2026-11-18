#!/usr/bin/env node
/**
 * Offline, zero-external-provider lexical candidate report for human QA.
 * This script does NOT modify Nara's runtime and MUST NOT approve answers.
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicOnlyQuestionSafe} from '../lib/nara/site-question-scope.mjs';
import {buildFaqReviewModel,suggestFaqForReview} from './lib/nara-faq-review-candidate.mjs';

const load=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const model=buildFaqReviewModel(usageGuides);
const bank=load('../docs/nara/customer-questions-1000.json');
const regression=load('../docs/nara/usage-guide-questions.json');
const challenge=load('../docs/nara/neural-challenge-v1.json');
const shadow=load('../docs/nara/paraphrase-shadow-v1.json');
const triage=load('../docs/nara/customer-1000-triage-20261116.json');

function getHint(question){
 if(!publicOnlyQuestionSafe(question))return null;
 return suggestFaqForReview(model,question);
}
function evaluateFixture(cases,allowsAlternatives=false){
 const rows=cases.map(row=>{
  const hint=getHint(row.question);
  const reviewable=!!hint?.reviewable;
  const expected=[row.guide,...allowsAlternatives?(row.alsoAccept??[]):[]];
  return {
   question:row.question,
   expectedGuide:row.guide,
   expectedFaqIndex:row.faqIndex??null,
   reviewable,
   candidateGuide:reviewable?hint.suggestedGuide:null,
   candidateFaqIndex:reviewable?hint.suggestedFaqIndex:null,
   candidateSimilarity:reviewable?hint.similarity:null,
   sourceMatch:reviewable&&expected.includes(hint.suggestedGuide),
   faqMatch:reviewable&&row.faqIndex!=null&&hint.suggestedGuide===row.guide&&
    hint.suggestedFaqIndex===row.faqIndex
  };
 });
 return {
  total:rows.length,
  reviewable:rows.filter(x=>x.reviewable).length,
  expectedSourceAmongReviewable:rows.filter(x=>x.sourceMatch).length,
  unexpectedSourceAmongReviewable:rows.filter(x=>x.reviewable&&!x.sourceMatch).length,
  expectedFaqAmongReviewable:rows.filter(x=>x.faqMatch).length,
  noCandidate:rows.filter(x=>!x.reviewable).length,
  wrongSourceExamples:rows.filter(x=>x.reviewable&&!x.sourceMatch).slice(0,10),
 };
}
const negative=[...(challenge.mustAbstain??[]),...(challenge.mustReject??[])];
const negativeReviewable=negative.filter(q=>getHint(q)?.reviewable).length;
const existing=new Map(triage.rows.map(row=>[row.id,row]));
const reviewRows=bank.cases.flatMap(row=>{
 const hint=getHint(row.question);
 if(!hint?.reviewable)return [];
 const previous=existing.get(row.id);
 return [{
  id:row.id,categoryId:row.categoryId,question:row.question,
  currentRetrievalStatus:previous?.retrievalStatus??null,
  currentHumanReviewStatus:false,
  suggestedGuide:hint.suggestedGuide,
  suggestedFaqIndex:hint.suggestedFaqIndex,
  similarity:hint.similarity,margin:hint.margin,
  factualCorrect:null,approved:false,
  warning:'SUGGESTION ONLY. Not an authorized Nara answer or verified citation.'
 }];
});
const report={
 schemaVersion:1,
 from:'61 authored public guides only',
 publicFaqCount:model.entryCount,
 candidateThreshold:{similarity:.40,margin:.20},
 method:'Weighted FAQ question/answer/title char 3-5 gram plus exact word TF-IDF cosine; no third-party model.',
 safetyGate:'publicOnlyQuestionSafe before candidate extraction',
 regression:evaluateFixture(regression.cases,true),
 challenge:evaluateFixture(challenge.cases),
 shadow:evaluateFixture(shadow.cases),
 negative:{total:negative.length,reviewable:negativeReviewable},
 bank:{total:bank.cases.length,reviewable:reviewRows.length,
  currentAbstentionsWithSuggestion:reviewRows.filter(x=>x.currentRetrievalStatus==='insufficient_evidence').length},
 independentlyHumanVerified:0,
 liveSiteVerified:false,
 productionIntegrated:false,
 notBlind:true,
 risk:'A high lexical score can still be a wrong answer. This report is only a QA lead list.',
 reviewRows
};
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
writeFileSync(new URL('nara-faq-review-candidates.json',cache),
 JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
 faqCount:report.publicFaqCount,regression:report.regression,
 challenge:report.challenge,shadow:report.shadow,
 negative:report.negative,bank:report.bank,
 productionIntegrated:false,
 output:'.cache/nara-faq-review-candidates.json'
},null,2));
// Never PASS the output as verified correctness; failures are diagnostic only.
if(process.argv.includes('--strict')&&(
 report.regression.unexpectedSourceAmongReviewable>0||
 report.negative.reviewable>0))process.exitCode=2;
