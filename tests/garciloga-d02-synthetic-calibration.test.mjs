import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const fixtures=JSON.parse(readFileSync(new URL("../docs/academy/garciloga-D02-A01-A09-synthetic-calibration.DRAFT.json",import.meta.url),"utf8"));
test("D02: nine distinct approved RUBRICS have 27 synthetic ungraded probes",()=>{
 assert.equal(fixtures.ownerDecision,"D02=A");
 assert.equal(fixtures.cases.length,9);
 assert.deepEqual(fixtures.cases.map(x=>x.id),["A01","A02","A03","A04","A05","A06","A07","A08","A09"]);
 assert.equal(fixtures.humanCalibrationVerdictsCompleted,9);
 assert.equal(fixtures.sandboxOnly,true);
 assert.equal(fixtures.publishable,false);
 assert.equal(fixtures.studentScoresGenerated,false);
 for(const c of fixtures.cases){
  assert.equal(c.baseRubricHumanApproved,true,c.id);
  assert.equal(c.approvedForRelease,false,c.id);
  assert.equal(c.requirementChecklist.length,3,c.id);
  assert.ok(c.criticalErrorExamples.length>=1,c.id);
  assert.equal(c.sharedDimensions.reduce((sum,d)=>sum+d.weight,0),100,c.id);
  assert.deepEqual(c.syntheticReviewProbes.map(p=>p.kind),["strong","missing","critical"],c.id);
  for(const probe of c.syntheticReviewProbes)assert.equal(probe.humanVerdict,"pending",probe.id);
  assert.ok(c.syntheticReviewProbes[0].requiredEvidence.every(e=>c.requirementChecklist.includes(e)),c.id);
  assert.ok(c.criticalErrorExamples.includes(c.syntheticReviewProbes[2].criticalError),c.id);
 }
});
test("D02: synthetic cases cannot pass themselves or create employment decisions",()=>{
 for(const c of fixtures.cases)for(const p of c.syntheticReviewProbes){
  assert.ok(p.expected!=="pass" && p.expected!=="certified" && p.expected!=="employment_eligible",p.id);
  assert.match(p.id,/^A0[1-9]-(S|M|C)$/);
 }
});

test("D02 nine case-specific synthetic scoring anchors respect individual approved rubric, but never confer certification",()=>{
 const expected={strong:88,missing:61,critical:91};
 for(const c of fixtures.cases){
  assert.equal(c.calibrationStatus,"human_approved_synthetic_packet_draft_only",c.id);
  assert.equal(c.calibrationApproval?.verdict,"APROBAR",c.id);
  assert.equal(c.calibrationApproval?.approvedByRole,"owner",c.id);
  assert.equal(c.calibrationApproval?.publishingAuthorized,false,c.id);
  assert.equal(c.calibrationApproval?.studentCertificationAuthorized,false,c.id);
  assert.equal(c.calibrationApproval?.individualProbeGradesConfirmed,false,c.id);
  assert.equal(c.requiredIndependentHumanReview,true,c.id);
  assert.equal(c.individualReviewerQuestions.length,4,c.id);
  for(const artifact of c.requirementChecklist)assert.ok(c.individualReviewerQuestions.some(q=>q.includes(artifact)),c.id);
  for(const error of c.criticalErrorExamples)assert.ok(c.individualReviewerQuestions.some(q=>q.includes(error)),c.id);
  const max=Object.fromEntries(c.sharedDimensions.map(d=>[d.key,d.weight]));
  for(const probe of c.syntheticReviewProbes){
   const h=probe.hypotheticalScoringExample, actual=h.pointsByDimension;
   assert.deepEqual(Object.keys(actual).sort(),Object.keys(max).sort());
   for(const [dim,n] of Object.entries(actual))assert.ok(Number.isInteger(n)&&n>=0&&n<=max[dim],probe.id+dim);
   assert.equal(Object.values(actual).reduce((n,v)=>n+v,0),h.indicativeTotal);
   assert.equal(h.indicativeTotal,expected[probe.kind]);
   assert.equal(h.humanScoringRequired,true);
   assert.equal(h.autoApproved,false);
   assert.equal(h.certificateIssued,false);
   assert.equal(probe.humanVerdict,"pending");
   if(probe.kind==="critical")assert.ok(h.indicativeTotal>=80&&h.safeInterpretation.includes("bloquear"));
  }
 }
 assert.equal(fixtures.humanCalibrationVerdictsCompleted,9);
 assert.equal(fixtures.studentScoresGenerated,false);
});

test("D02: approvals change only the nine calibration packet decisions, not 27 probes, certificates or release",()=>{
 assert.equal(fixtures.cases.filter(c=>c.calibrationApproval?.verdict==="APROBAR").length,9);
 assert.equal(fixtures.publishable,false);
 assert.equal(fixtures.studentScoresGenerated,false);
 for(const c of fixtures.cases){
  assert.equal(c.approvedForRelease,false);
  assert.equal(c.calibrationApproval.reviewedDate,"2026-10-12");
  assert.equal(c.calibrationApproval.observations,"Ninguna");
  for(const p of c.syntheticReviewProbes){
   assert.equal(p.humanVerdict,"pending");
   assert.equal(p.hypotheticalScoringExample.autoApproved,false);
   assert.equal(p.hypotheticalScoringExample.certificateIssued,false);
  }
 }
});
