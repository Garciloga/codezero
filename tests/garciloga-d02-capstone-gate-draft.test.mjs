import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {precheckPrivateCapstone} from "../lib/garciloga-d02-capstone-gate-draft.ts";
const manifest=JSON.parse(readFileSync(new URL("../docs/academy/garciloga-D02-A01-A09-synthetic-calibration.DRAFT.json",import.meta.url),"utf8"));
test("D02 each approved rubric is gated by three unique evidence artifacts, not auto-graded",()=>{
 for(const casefile of manifest.cases){
  const profile=casefile;
  const base={learnerId:"SYN-learner",reviewerId:"SYN-expert",criticalErrors:[],
   evidenceArtifactNames:casefile.requirementChecklist};
  const passed=precheckPrivateCapstone(profile,base);
  assert.equal(passed.status,"pending_independent_human_review",casefile.id);
  assert.equal(passed.canPass,false,casefile.id);
  assert.equal(passed.canIssueCertificate,false,casefile.id);
  const missing=precheckPrivateCapstone(profile,{...base,evidenceArtifactNames:base.evidenceArtifactNames.slice(1)});
  assert.equal(missing.status,"needs_revision",casefile.id);
  const critical=precheckPrivateCapstone(profile,{...base,criticalErrors:[casefile.criticalErrorExamples[0]]});
  assert.equal(critical.status,"blocked_critical_error",casefile.id);
  const self=precheckPrivateCapstone(profile,{...base,reviewerId:base.learnerId});
  assert.equal(self.readyForHumanReview,false,casefile.id);
  const duplicate=precheckPrivateCapstone(profile,{...base,evidenceArtifactNames:[...base.evidenceArtifactNames,base.evidenceArtifactNames[0]]});
  assert.equal(duplicate.readyForHumanReview,false,casefile.id);
 }
});
test("D02 unknown or malformed rubric fails closed",()=>{
 const fake={id:"A99",requirementChecklist:["one","two","three"],criticalErrorExamples:["risk"]};
 assert.equal(precheckPrivateCapstone(fake,{evidenceArtifactNames:fake.requirementChecklist,criticalErrors:[],reviewerId:"SYN-reviewer",learnerId:"SYN-learner"}).readyForHumanReview,false);
});
