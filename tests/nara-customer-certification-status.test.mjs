import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const data=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const status=data('../docs/nara/NARA_1000_CERTIFICATION_STATUS.json');
const triage=data('../docs/nara/customer-1000-triage-20261116.json');
const bank=data('../docs/nara/customer-questions-1000.json');

test('certification snapshot reflects the current bank and the full triage',()=>{
 assert.equal(bank.cases.length,1000);
 assert.equal(bank.categories.length,50);
 assert.equal(triage.summary.total,1000);
 assert.equal(triage.rows.length,1000);
 assert.equal(status.total,1000);
 assert.equal(status.sourceCandidates,
  triage.summary.counts.answer_candidate_needs_semantic_review);
 assert.equal(status.abstentions,1000-status.sourceCandidates);
 assert.equal(status.sourceCandidates+status.abstentions,status.total);
 assert.equal(triage.summary.byCategory.length,50);
 assert.ok(triage.summary.byCategory.every(row=>
  row.total===20&&row.candidates+row.abstentions===20));
});

test('no unsupported certification or false production state is committed',()=>{
 assert.equal(status.independentlyCertified,0);
 assert.equal(status.pendingIndependentReview,1000);
 assert.equal(status.readyForProduction,false);
 assert.equal(status.merged,false);
 assert.equal(status.deployedFromPr,false);
 assert.equal(status.gitHubChecks,'FAILURE_UNDIAGNOSED');
 assert.equal(status.liveGuideHttpVerification,'NOT_AVAILABLE');
 assert.equal(status.independentReviewerRequirement,2);
 assert.equal(status.manualOwnerApprovalRequired,true);
 assert.equal(status.staticCodeSourceInspection.codeTraces,32);
 assert.equal(status.staticCodeSourceInspection.independentCertifications,0);
 assert.equal(status.staticCodeSourceInspection.path,
  'docs/nara/NARA_7_STATIC_SOURCE_TRACES.json');
 assert.equal(status.p0PrivacyAbstentionTriage.aggregateUniqueCodeInspectedAfterBlock20,76);
 assert.equal(status.p0PrivacyAbstentionTriage.aggregateP0StillWithoutSpecificCodeReview,0);
 assert.equal(status.sourceCountsSnapshotAsOfPreviousEvaluation.mayChangeAfterFaqRerun,true);
 assert.equal(status.p0SecurityRemaining13Audit.nodeSuiteStatus,'NOT_RUN');
 assert.ok(triage.rows.every(row=>row.reviewed===false&&
  row.factualCorrect===null&&row.humanDecision===null));
});
