import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const pack=JSON.parse(readFileSync(new URL("../docs/academy/garciloga-D02-human-calibration-review-packets.DRAFT.json",import.meta.url),"utf8"));
test("D02: nine human-approved calibration packets contain 27 distinct ungraded synthetic examples",()=>{
 assert.equal(pack.humanCalibrationsCompleted,9);
 assert.equal(pack.releaseAllowed,false);
 assert.equal(pack.allCasesFictitious,true);
 assert.equal(pack.canApproveLearner,false);
 assert.equal(pack.individualSyntheticProbeVerdictsApproved,0);
 assert.deepEqual(pack.cases.map(x=>x.id),["A01","A02","A03","A04","A05","A06","A07","A08","A09"]);
 const descriptions=new Set();
 for(const c of pack.cases){
  assert.equal(c.humanCalibrationApproval?.verdict,"APROBAR",c.id);
  assert.equal(c.humanCalibrationApproval?.reviewerRole,"owner",c.id);
  assert.equal(c.humanCalibrationApproval?.recordedDate,"2026-10-12",c.id);
  assert.equal(c.humanCalibrationApproval?.observations,"Ninguna",c.id);
  assert.equal(c.humanCalibrationApproval?.realStudentReview,false,c.id);
  assert.equal(c.humanCalibrationApproval?.automaticCertification,false,c.id);
  assert.equal(c.humanCalibrationApproval?.publishingAuthorized,false,c.id);
  assert.equal(c.reviewerQuestions.length,4,c.id);
  assert.equal(c.requiredEvidence.length,3,c.id);
  assert.equal(c.probes.length,3,c.id);
  assert.equal(c.criticalFlags.length,2,c.id);
  assert.deepEqual(c.probes.map(p=>p.kind),["strong","missing","critical"],c.id);
  for(const p of c.probes){
   descriptions.add(p.syntheticContext);
   assert.equal(p.humanVerdict,"PENDING",p.id);
   assert.equal(p.reviewedBy,null,p.id);
   assert.equal(p.reviewedAt,null,p.id);
   assert.equal(p.mayCertify,false,p.id);
   assert.ok(p.syntheticArtifacts.length>0,p.id);
   assert.equal(Object.values(p.illustrativePoints).reduce((s,v)=>s+v,0),p.illustrativeTotal,p.id);
  }
  assert.equal(c.probes[0].expectedRouting,"HUMAN_REVIEW_REQUIRED");
  assert.equal(c.probes[1].expectedRouting,"REVISION_REQUIRED");
  assert.equal(c.probes[2].expectedRouting,"CRITICAL_ERROR_BLOCK");
  assert.ok(c.probes[2].illustrativeTotal>c.probes[1].illustrativeTotal);
 }
 assert.equal(descriptions.size,9);
});
