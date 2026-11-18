import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {knownMismatchedQuestionSources} from '../lib/nara/known-mismatched-question-sources.mjs';
import {buildAbstentionReviewQueue,abstentionReviewCsv}
 from '../scripts/lib/nara-abstention-review-queue.mjs';

const load=name=>JSON.parse(readFileSync(
 new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const bank=load('customer-questions-1000.json');
const triage=load('customer-1000-triage-20261116.json');
const snapshot=load('NARA_ABSTENTION_REVIEW_QUEUE.json');

test('all 968 abstentions are individually queued exactly once, no answers approved',()=>{
 const report=buildAbstentionReviewQueue({
  bank,triage,knownMismatches:knownMismatchedQuestionSources
 });
 assert.equal(report.total,968);
 assert.equal(report.answerCandidatesExcluded,32);
 assert.equal(report.knownNonresponsiveSourcePairs,87);
 assert.equal(new Set(report.rows.map(r=>r.id)).size,968);
 assert.deepEqual(report.byLane,snapshot.byLane);
 assert.deepEqual(report.byPriority,snapshot.byPriority);
 assert.deepEqual(report.rows,snapshot.rows);
 assert.ok(report.rows.every(r=>r.humanReviewed===false&&
  r.verifiedDecision===null&&r.actualFeatureVerified===null&&
  r.livePublicSourceVerified===null&&r.approved===false&&r.certified===false));
 assert.equal(report.independentlyVerified,0);
});

test('known mismatches and scope-blocked questions are separated without approving either',()=>{
 const report=buildAbstentionReviewQueue({bank,triage,knownMismatches:knownMismatchedQuestionSources});
 assert.equal(report.byLane.private_or_out_of_scope_needs_policy_audit,3);
 assert.equal(report.byLane.observed_nonresponsive_citation_needs_source_audit,87);
 const wrong=new Map(knownMismatchedQuestionSources.map(x=>[x.id,x]));
 for(const row of report.rows){
  if(wrong.has(row.id)){
   assert.equal(row.rejectedSourceUrl,wrong.get(row.id).sourceUrl);
   assert.ok(row.rejectedSourceReason);
  }else{
   assert.equal(row.rejectedSourceUrl,null);
  }
  assert.ok(row.verificationNeeded.length>=2);
 }
});

test('stale or synthetic prior approvals cannot enter the review queue',()=>{
 const tampered={...triage,rows:triage.rows.map(row=>({...row}))};
 tampered.rows.find(r=>r.id===291).reviewed=true;
 assert.throws(()=>buildAbstentionReviewQueue({
  bank,triage:tampered,knownMismatches:knownMismatchedQuestionSources
 }),/TRIAGE_MUST_NOT_BE_PREAPPROVED/);
 const duplicate={...triage,rows:triage.rows.slice()};
 duplicate.rows[1]=duplicate.rows[0];
 assert.throws(()=>buildAbstentionReviewQueue({
  bank,triage:duplicate,knownMismatches:knownMismatchedQuestionSources
 }),/INVALID_TRIAGE_ALIGNMENT/);
});

test('CSV exports never permit spreadsheet formula injection',()=>{
 const report=buildAbstentionReviewQueue({bank,triage,knownMismatches:knownMismatchedQuestionSources});
 const sample={...report,rows:[{...report.rows[0],question:'=HYPERLINK("https://evil.example","click")'}]};
 const csv=abstentionReviewCsv(sample);
 assert.match(csv,/"'=HYPERLINK\(""https:\/\/evil\.example"",""click""\)"/);
 assert.ok(csv.startsWith('id,categoryId,priority,lane,question,'));
 assert.ok(csv.endsWith('\n'));
});
