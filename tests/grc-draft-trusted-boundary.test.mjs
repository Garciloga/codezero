import test from "node:test";
import assert from "node:assert/strict";
import {previewTrustedGrcDraftReview} from "../lib/grc-draft-trusted-boundary.ts";
const actor={userId:"SYN-reviewer",tenantId:"SYN-tenant-A",active:true,role:"reviewer"};
const submission={id:"SYN-submission",tenantId:"SYN-tenant-A",learnerId:"SYN-learner",level:4,
 requiredPracticeIds:["1","2","3","4","5"],completedPracticeIds:["1","2","3","4","5"],
 verifiedEvidenceReferences:["ev1","ev2","ev3","ev4","ev5"]};
const review={competencyScores:{evidence:4,reasoning:4,risk:3,communication:3,execution:3},
 criticalErrors:[],observedAt:"2026-10-10T10:00:00Z"};
const now=new Date("2026-10-12T10:00:00Z");
const reader=(a=actor,s=submission)=>({getCurrentActor:async()=>a,getStoredSubmission:async()=>s});
test("GRC P0: an authenticated, independent reviewer may PREVIEW but cannot mutate progress",async()=>{
 const response=await previewTrustedGrcDraftReview("SYN-reviewer",{submissionId:submission.id,review},reader(),now);
 assert.equal(response.status,"requires_independent_human_commit");
 assert.equal(response.canWriteProgress,false);
 assert.equal(response.assessment.score100,85);
});
test("GRC P0: trusted server actor cannot be impersonated by client or foreign membership",async()=>{
 for(const [identity,person,record] of [
 ["SYN-hacker",actor,submission],
 ["SYN-reviewer",{...actor,active:false},submission],
 ["SYN-reviewer",{...actor,tenantId:"SYN-tenant-B"},submission],
 ["SYN-reviewer",{...actor,userId:"SYN-other"},submission],
 ["SYN-reviewer",{...actor,userId:"SYN-learner"},submission],
 ["SYN-reviewer",{...actor,role:"learner"},submission],
 ["SYN-reviewer",actor,{...submission,id:"SYN-other-submission"}]
 ]){
  const result=await previewTrustedGrcDraftReview(identity,{submissionId:submission.id,review},reader(person,record),now);
  assert.equal(result.status,"denied",JSON.stringify([identity,person]));
  assert.equal(result.canWriteProgress,false);
 }
});
test("GRC P0: missing session/evidence, critical error, future review and weak grade fail closed",async()=>{
 const base={submissionId:submission.id,review};
 const bad=[
  [null,base,reader()],
  ["SYN-reviewer",{...base,review:{...review,criticalErrors:["privacy_exposure"]}},reader()],
  ["SYN-reviewer",{...base,review:{...review,observedAt:"2026-12-01T10:00:00Z"}},reader()],
  ["SYN-reviewer",base,reader(actor,{...submission,verifiedEvidenceReferences:["ev1"]})],
  ["SYN-reviewer",{...base,review:{...review,competencyScores:{evidence:3,reasoning:3,risk:3,communication:3,execution:3}}},reader()]
 ];
 for(const [identity,req,repository] of bad){
  const result=await previewTrustedGrcDraftReview(identity,req,repository,now);
  assert.equal(result.status,"denied");
  assert.equal(result.canWriteProgress,false);
 }
});
