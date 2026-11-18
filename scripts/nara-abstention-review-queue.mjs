#!/usr/bin/env node
/**
 * Offline, no-generate human review intake of all Nara customer abstentions.
 * No external service, no authentication, no runtime routing, no certification.
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {knownMismatchedQuestionSources} from '../lib/nara/known-mismatched-question-sources.mjs';
import {buildAbstentionReviewQueue,abstentionReviewCsv} from './lib/nara-abstention-review-queue.mjs';
const load=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const report=buildAbstentionReviewQueue({
 bank:load('../docs/nara/customer-questions-1000.json'),
 triage:load('../docs/nara/customer-1000-triage-20261116.json'),
 knownMismatches:knownMismatchedQuestionSources
});
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
writeFileSync(new URL('nara-abstention-review-queue.json',cache),
 JSON.stringify(report,null,2)+'\n',{mode:0o600});
writeFileSync(new URL('nara-abstention-review-queue.csv',cache),
 abstentionReviewCsv(report),{mode:0o600});
console.log(JSON.stringify({
 total:report.total,answerCandidatesExcluded:report.answerCandidatesExcluded,
 reviewLanes:report.byLane,priorities:report.byPriority,
 humanReviewed:0,certified:0,productionApproved:false,
 output:'.cache/nara-abstention-review-queue.{json,csv}'
},null,2));
// The CLI cannot certify; --strict protects workflows that would require a full review.
if(process.argv.includes('--strict'))process.exitCode=2;
