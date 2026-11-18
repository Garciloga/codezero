#!/usr/bin/env node
/**
 * Read-only quality/certification evidence gate for Nara's 1,000 questions.
 *
 * No remote writes, no model-training, no source auto-approval. Reads evidence
 * artifacts produced separately by CI, live-site audit and human reviewers.
 */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {evaluateCustomerCertification} from './lib/nara-customer-certification-gate.mjs';

const load=path=>{
 const file=new URL(path,import.meta.url);
 return existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
};
const bank=load('../docs/nara/customer-questions-1000.json');
const coverage=load('../.cache/nara-customer-question-coverage.json');
const reviews=load('../.cache/nara-customer-independent-reviews.json');
const live=load('../.cache/nara-public-live-guide-crawl.json');
const checks=load('../.cache/nara-certification-check-evidence.json');
const release=load('../.cache/nara-certification-owner-approval.json');
const commitArg=process.argv.find(arg=>/^--commit=([a-f0-9]{40})$/.test(arg));
const commit=commitArg?commitArg.split('=')[1]:
 typeof process.env.GITHUB_SHA==='string'?process.env.GITHUB_SHA:'';
const report=evaluateCustomerCertification({
 bank,coverage,reviews:reviews??{entries:[]},live,
 checks:checks??{},release,commit,now:new Date().toISOString()
});
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
writeFileSync(new URL('nara-customer-certification-gate.json',cache),
 JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
 total:report.total,
 independentlyReviewedEntries:report.independentReviewEntries,
 structurallyEligibleDecisions:report.approvedDecisions,
 unreviewedOrUnverified:report.remaining,
 answersWithLiveVerbatimEvidence:report.answerEvidencePassed,
 reviewedAbstentions:report.abstentionReviewed,
 globalChecks:report.globalChecks,
 publishedSiteFresh:report.freshLivePublicCrawl,
 ownerApproved:report.ownerApproved,
 readyForIndependentFinalAudit:report.readyForIndependentFinalAudit,
 certifiedByThisTool:false,
 productionActivated:false,
 artifact:'.cache/nara-customer-certification-gate.json'
},null,2));
if(process.argv.includes('--strict')&&!report.readyForIndependentFinalAudit)
 process.exitCode=2;
