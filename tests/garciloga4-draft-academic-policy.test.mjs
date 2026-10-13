import test from "node:test";
import assert from "node:assert/strict";
import {
 FOCUS_SPECIALIZATIONS,POSITION_ADDITIONS,RUBRIC_WEIGHTS,
 finalizeDraftAcademicActivity,draftAcademicLocaleGate,draftDiagnosticPlan
} from "../lib/garciloga4-draft-academic-policy.ts";
const learnerId="learner_Demo",submissionId="sub_Demo";
const objective=(id,correct=true)=>({activityId:id,learnerId,correct,serverVerified:true,attemptId:"attempt_"+id});
const review=(position,override={})=>({
 reviewerId:"reviewer_Independent",learnerId,submissionId,rubricVersion:"rubric_v1",
 dimensionScores:{evidence:4,reasoning:4,risk:4,communication:4,execution:4},
 positionAddition:POSITION_ADDITIONS[position],criticalFailure:false,approved:true,
 independent:true,...override});
const judge=(position="customer_success",args={})=>finalizeDraftAcademicActivity({
 position,learnerId,submissionId,expectedObjectives:["q1","q2"],
 objectives:[objective("q1"),objective("q2")],hasWrittenReasoning:true,
 hasCriticalDecision:true,review:null,...args
});
test("Q09: three focused specializations reused, no invented extra titles",()=>{
 assert.deepEqual([...FOCUS_SPECIALIZATIONS],["customer_success","onboarding","customer_support"]);
 assert.equal(Object.keys(POSITION_ADDITIONS).length,9);
 assert.equal(Object.values(RUBRIC_WEIGHTS).reduce((x,y)=>x+y,0),100);
});
test("Q11/Q12: server objectives alone cannot pass human-reviewed project or issue certificate",()=>{
 const pending=judge();
 assert.equal(pending.state,"awaiting_human_review");
 assert.equal(pending.certificateIssued,false);
 const objectiveFailed=judge("customer_success",{objectives:[objective("q1"),objective("q2",false)],review:review("customer_success")});
 assert.equal(objectiveFailed.state,"not_completed");
 const full=judge("customer_success",{review:review("customer_success")});
 assert.equal(full.state,"activity_completed");
 assert.equal(full.privateProgressLabel,"Actividad completada · sin certificado");
 assert.equal(full.certificateIssued,false);
 assert.equal(full.publishableCredential,false);
 assert.equal(judge("customer_success",{review:review("customer_success",{criticalFailure:true})}).state,"needs_revision");
 assert.equal(judge("customer_success",{review:review("customer_success",{approved:false})}).state,"needs_revision");
 assert.equal(judge("customer_success",{review:review("customer_success",{dimensionScores:{
  evidence:4,reasoning:1,risk:1,communication:1,execution:1}})}).state,"needs_revision");
});
test("Q10: role-specific rubric and scope prevent spoofed reviews and scores",()=>{
 assert.throws(()=>judge("onboarding",{review:review("customer_success")}),/UNTRUSTED_HUMAN_REVIEW/);
 assert.throws(()=>judge("onboarding",{review:review("onboarding",{learnerId:"learner_other"})}),/UNTRUSTED_HUMAN_REVIEW/);
 assert.throws(()=>judge("onboarding",{review:review("onboarding",{submissionId:"sub_other"})}),/UNTRUSTED_HUMAN_REVIEW/);
 assert.throws(()=>judge("onboarding",{review:review("onboarding",{dimensionScores:{
 evidence:5,reasoning:4,risk:4,communication:4,execution:4}})}),/INVALID_HUMAN_RUBRIC/);
 assert.throws(()=>judge("onboarding",{objectives:[objective("q1"),{...objective("q2"),learnerId:"learner_other"}]}),/UNVERIFIED_OR_FOREIGN_OBJECTIVE/);
 assert.throws(()=>judge("onboarding",{objectives:[objective("q1"),objective("q1")]}),/UNVERIFIED_OR_FOREIGN_OBJECTIVE/);
});
test("Q11: objective-only draft may complete privately, never claim verified badge",()=>{
 const response=judge("customer_support",{hasWrittenReasoning:false,hasCriticalDecision:false});
 assert.equal(response.state,"activity_completed");
 assert.equal(response.certificateIssued,false);
});
test("Q13: human locale review required separately for ES EN PT FR",()=>{
 for(const code of ["es","en"]){
  const result=draftAcademicLocaleGate(code,["es"]);
  assert.equal(result.priority,true);
  if(code==="en")assert.equal(result.publishableForThisCourse,false);
 }
 for(const code of ["pt","fr"]){
  assert.equal(draftAcademicLocaleGate(code,["es","en"]).betaOrHidden,true);
 }
 assert.equal(draftAcademicLocaleGate("en",["es","en"]).publishableForThisCourse,true);
});
test("Q14: quick and comprehensive plans do not infer employment or issue badges",()=>{
 const fast=draftDiagnosticPlan("quick"),long=draftDiagnosticPlan("comprehensive");
 assert.equal(fast.estimatedMinutes,10);
 assert.equal(long.estimatedMinutes,25);
 assert.ok(long.caseCount>fast.caseCount);
 assert.equal(long.employmentInference,false);
 assert.equal(fast.publicBadge,false);
 assert.throws(()=>draftDiagnosticPlan("job_fit"),/INVALID_DIAGNOSTIC_MODE/);
});
