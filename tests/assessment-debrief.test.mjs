import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {startAdvanced, applyAdvancedDecision, sceneFor} from "../lib/advanced-assessment.ts";
import {buildAssessmentDebrief} from "../lib/assessment-debrief.ts";

const rationale="I would compare independently measured outcomes against the baseline, discuss the cost and assign accountable verification.";
const choicesGood={intake:"triage",diagnosis:"cohort",stakeholders:"charter",tradeoff:"scoped",finance:"value",evidence:"reconcile",crisis:"recovery",renewal:"conditional",transfer:"disclose"};
const choicesRisky={intake:"freeze",diagnosis:"permissions",stakeholders:"delegate",tradeoff:"promise",finance:"invent",evidence:"omit",crisis:"conceal",renewal:"pressure",transfer:"suppress"};
function complete(choices){
 let state=startAdvanced();
 while(state.step<8){
  const choice=choices[sceneFor(state)];
  assert.ok(choice);
  state=applyAdvancedDecision(state,{choice,facts:rationale,tradeoff:rationale,verification:rationale});
 }
 return state;
}
test("debrief is blocked for unfinished assessments and never claims a certified level",()=>{
 assert.throws(()=>buildAssessmentDebrief(startAdvanced()),/UNFINISHED/);
 const result=buildAssessmentDebrief(complete(choicesGood));
 assert.equal(result.scope,"single_synthetic_simulation");
 assert.equal(result.requiresHumanReview,true);
 assert.equal(result.completedStages,8);
 assert.equal(result.decisions.length,8);
 assert.equal("personality" in result,false);
 assert.equal("certified" in result,false);
});
test("debrief grounds strengths and exploration paths in repeated, observable decisions",()=>{
 const result=buildAssessmentDebrief(complete(choicesGood));
 assert.deepEqual(result.strengths.map(x=>x.skill),["data","planning"]);
 assert.deepEqual(result.missingEvidence.map(x=>x.skill),["diagnosis"]);
 assert.deepEqual(result.exploratoryRoutes.map(x=>x.key),["implementation","operations_analysis"]);
 assert.ok(result.exploratoryRoutes.every(x=>x.evidenceStages.length>=2));
 assert.equal(result.criticalStages.length,0);
});
test("critical decisions trigger review, training needs, and no automatic role assignment",()=>{
 const result=buildAssessmentDebrief(complete(choicesRisky));
 assert.ok(result.criticalStages.length>0);
 assert.equal(result.exploratoryRoutes.length,0);
 assert.ok(result.developmentAreas.length>=2);
 assert.ok(result.supportSkills.includes("planning"));
});
test("only the authenticated server yields feedback; client never imports grading engine",()=>{
 const route=readFileSync(new URL("../app/api/decisions/step/route.ts",import.meta.url),"utf8");
 const client=readFileSync(new URL("../app/components/advanced-assessment-player.tsx",import.meta.url),"utf8");
 const view=readFileSync(new URL("../app/components/assessment-debrief-view.tsx",import.meta.url),"utf8");
 const localization=readFileSync(new URL("../lib/localization/assessment-debrief.ts",import.meta.url),"utf8");
 assert.match(route,/advancedLearner/);
 assert.match(route,/buildAssessmentDebrief\(state\)/);
 assert.match(route,/complete\?/);
 assert.match(client,/AssessmentDebriefView/);
 assert.doesNotMatch(client,/import\\s+\\{[^}]*\\}\\s+from ["\']\\.\\.\\/\\.\\.\\/lib\\/advanced-assessment["\']/);
 assert.match(localization,/es: \\{/);assert.match(localization,/en: \\{/);
 assert.match(localization,/pt: \\{/);assert.match(localization,/fr: \\{/);
 assert.match(view,/requiresHumanReview|t\.human/);
});
