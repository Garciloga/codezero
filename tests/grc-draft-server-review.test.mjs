import test from "node:test";
import assert from "node:assert/strict";
import {assessDraftSubmission} from "../lib/grc-draft-server-review.ts";
const actor={userId:"reviewer-A",tenantId:"tenant-A",active:true,role:"reviewer"};
const submission={id:"submission-A",tenantId:"tenant-A",learnerId:"learner-A",level:1,requiredPracticeIds:["a","b","c","d","e"],completedPracticeIds:["a","b","c","d","e"],verifiedEvidenceReferences:["ev1","ev2","ev3","ev4","ev5"]};
const input={competencyScores:{a:4,b:4,c:3,d:3,e:3},criticalErrors:[],observedAt:"2026-10-10T13:00:00Z"};
const now=new Date("2026-10-12T12:00:00Z");
const assess=(a=actor,s=submission,i=input)=>assessDraftSubmission(a,s,i,now);
test("verified independent reviewer can assess a valid submission",()=>{
 const result=assess();assert.equal(result.allowed,true);assert.equal(result.assessment.score100,85);
});
test("identity, role and tenant cannot be supplied by untrusted request",()=>{
 for(const a of [null,{...actor,active:false},{...actor,role:"learner"},{...actor,tenantId:"tenant-B"},{...actor,userId:"learner-A"}]){
  assert.equal(assess(a).allowed,false,JSON.stringify(a));
 }
});
test("missing evidence, incomplete exercises, future review and critical errors deny",()=>{
 for(const [s,i] of [
  [{...submission,verifiedEvidenceReferences:["ev1"]},input],
  [{...submission,completedPracticeIds:["a"]},input],
  [submission,{...input,observedAt:"2026-11-01T00:00:00Z"}],
  [submission,{...input,criticalErrors:["privacy_exposure"]}],
  [{...submission,level:16},input]
 ])assert.equal(assess(actor,s,i).allowed,false);
});
