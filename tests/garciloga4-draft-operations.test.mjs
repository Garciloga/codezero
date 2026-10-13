import test from "node:test";
import assert from "node:assert/strict";
import {selectVerifiedReleaseModules,summarizeSyntheticPilot,syntheticCompanyTemplate,
 draftInternalTicket,projectSyntheticOperatingMargin} from "../lib/garciloga4-draft-operations.ts";
const safe={id:"faro_pilot",buildPassed:true,securityPassed:true,browsersPassed:true,
 humanQaPassed:true,isolatedDataQaPassed:true,enabledInProduction:false};
test("Q02: only fully checked modules qualify for a future owner approval; nothing deploys",()=>{
 const result=selectVerifiedReleaseModules([safe,{...safe,id:"new_courses",humanQaPassed:false},
 {...safe,id:"billing",isolatedDataQaPassed:false}]);
 assert.deepEqual(result.ready,["faro_pilot"]);
 assert.deepEqual(result.held.map(x=>x.id),["new_courses","billing"]);
 assert.equal(result.requiresOwnerApproval,true);
 assert.equal(result.deployed,false);
 assert.throws(()=>selectVerifiedReleaseModules([{...safe,enabledInProduction:true}]),/RELEASE_FLAG_MUST_REMAIN_OFF/);
 assert.throws(()=>selectVerifiedReleaseModules([safe,safe]),/INVALID_RELEASE_MANIFEST/);
});
test("Q04: synthetic QA metrics are aggregated without learner identities or employment claims",()=>{
 const report=summarizeSyntheticPilot([
 {runId:"runA",completedStages:6,totalStages:6,deniedAccessChecks:4,securityChecks:4,
 evidenceReviewed:2,evidenceSubmitted:3,feedbackCount:2,feedbackScoreTotal:9},
 {runId:"runB",completedStages:3,totalStages:6,deniedAccessChecks:2,securityChecks:2,
 evidenceReviewed:1,evidenceSubmitted:1,feedbackCount:0,feedbackScoreTotal:0}
 ]);
 assert.equal(report.runs,2);assert.equal(report.completedRuns,1);
 assert.equal(report.successfulSecurityChecks,6);
 assert.equal(report.meanFeedback,4.5);
 assert.equal(report.noPersonalProfiles,true);
 assert.equal(JSON.stringify(report).includes("runA"),false);
 assert.throws(()=>summarizeSyntheticPilot([{runId:"x",completedStages:7,totalStages:6,
 deniedAccessChecks:0,securityChecks:0,evidenceReviewed:0,evidenceSubmitted:0,
 feedbackCount:0,feedbackScoreTotal:0}]),/INVALID_PILOT_METRIC/);
});
test("Q15: all company templates contain demo-only deterministic data",()=>{
 for(const key of ["saas","fintech","logistics","retail","hr_software"]){
  const t=syntheticCompanyTemplate(key);
  assert.equal(t.synthetic,true);assert.equal(t.hasRealCustomerData,false);
  assert.ok(t.supportVolume>0);
 }
 assert.throws(()=>syntheticCompanyTemplate("real_client"),/UNKNOWN_DEMO_TEMPLATE/);
});
test("Q17: internal incident intake is a non-persistent test fixture",()=>{
 const incident=draftInternalTicket({issueKey:"incident_Synthetic1",category:"accessibility",
 severity:"high",createdByRole:"qa"});
 assert.equal(incident.status,"draft_open");
 assert.equal(incident.containsRealCustomerData,false);
 assert.equal(incident.source,"internal_test");
 assert.throws(()=>draftInternalTicket({issueKey:"x",category:"technical",
 severity:"low",createdByRole:"qa"}),/INVALID_INCIDENT_TEMPLATE/);
});
test("Q18: internal projected margin never computes personal Mexican taxes",()=>{
 const r=projectSyntheticOperatingMargin({expectedRevenueCents:500000,
 fixedOperatingCostsCents:130000,variableCostsCents:80000,processingFeesCents:15000});
 assert.equal(r.contributionCents,275000);
 assert.equal(r.estimatedMarginPercent,55);
 assert.equal(r.personalTaxCalculation,false);
 assert.equal(r.satOpinion,false);
 assert.throws(()=>projectSyntheticOperatingMargin({expectedRevenueCents:10,
 fixedOperatingCostsCents:-1,variableCostsCents:0,processingFeesCents:0}),/INVALID_FINANCE_INPUT/);
});
