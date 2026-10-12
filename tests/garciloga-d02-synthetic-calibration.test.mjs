import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const fixtures=JSON.parse(readFileSync(new URL("../docs/academy/garciloga-D02-A01-A09-synthetic-calibration.DRAFT.json",import.meta.url),"utf8"));
test("D02: nine distinct approved RUBRICS have 27 synthetic ungraded probes",()=>{
 assert.equal(fixtures.ownerDecision,"D02=A");
 assert.equal(fixtures.cases.length,9);
 assert.deepEqual(fixtures.cases.map(x=>x.id),["A01","A02","A03","A04","A05","A06","A07","A08","A09"]);
 assert.equal(fixtures.humanCalibrationVerdictsCompleted,0);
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
