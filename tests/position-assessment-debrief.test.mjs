import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {POSITION_PROGRAMS,positionGrade} from "../lib/position-curriculum.ts";
import {buildPositionAssessmentDebrief} from "../lib/position-assessment-debrief.ts";
import {assessmentPlanCopyFor} from "../lib/localization/assessment-next-plan.ts";

test("all nine existing curricula produce explanatory feedback grounded in saved exam answers",()=>{
 const programs=Object.values(POSITION_PROGRAMS);
 assert.equal(programs.length,9);
 for(const program of programs){
  assert.equal(program.exams.length,15);
  for(const exam of [program.exams[0],program.exams[14]]){
   const answers=exam.decisions.map(q=>q.correct);
   const report=buildPositionAssessmentDebrief(exam,answers,program.lessons,"es");
   assert.ok(report,program.key);
   assert.equal(report.correctChoices,answers.length);
   assert.equal(report.observedChoices,answers.length);
   assert.deepEqual(report.reviewQuestionNumbers,[]);
   assert.deepEqual(report.steps.map(x=>x.day),[7,30,90]);
   assert.equal(report.steps[2].activityKey,exam.key);
   assert.equal(report.insufficientForProfessionalFit,true);
   assert.ok(report.steps.slice(0,2).every(x=>program.lessons.some(lesson=>lesson.key===x.activityKey&&lesson.level===exam.level)),program.key);
  }
 }
});
test("wrong decisions are mapped to exact question numbers without changing grading",()=>{
 const program=POSITION_PROGRAMS.onboarding,exam=program.exams[2];
 const answers=exam.decisions.map((q,i)=>i===0?(q.correct+1)%q.options.length:q.correct);
 const baseline=positionGrade(exam,answers);
 const report=buildPositionAssessmentDebrief(exam,answers,program.lessons,"es");
 assert.ok(report);
 assert.deepEqual(report.reviewQuestionNumbers,[1]);
 assert.equal(report.correctChoices,answers.length-1);
 assert.equal(baseline.reduce((sum,n)=>sum+n,0),report.correctChoices);
 assert.equal(report.reviewFeedback[0].questionNumber,1);
 assert.equal(report.steps[2].action,"reassess");
 const french=buildPositionAssessmentDebrief(exam,answers,program.lessons,"fr");
 assert.ok(french?.reviewFeedback[0].explanation);
});
test("incomplete, invalid and non-exam evidence cannot generate personal conclusions",()=>{
 const program=POSITION_PROGRAMS.customer_success,exam=program.exams[0];
 assert.equal(buildPositionAssessmentDebrief(exam,[],program.lessons,"es"),null);
 assert.equal(buildPositionAssessmentDebrief(exam,Array(exam.decisions.length).fill(999),program.lessons,"es"),null);
 assert.equal(buildPositionAssessmentDebrief(exam,Array(exam.decisions.length).fill("0"),program.lessons,"es"),null);
 assert.equal(buildPositionAssessmentDebrief(program.lessons[0],[],program.lessons,"es"),null);
});
test("roadmap UI is read-only, localized and gated to existing owner's submitted attempt",()=>{
 const page=readFileSync(new URL("../app/positions/page.tsx",import.meta.url),"utf8");
 const view=readFileSync(new URL("../app/components/position-exam-debrief.tsx",import.meta.url),"utf8");
 const faro=readFileSync(new URL("../app/components/assessment-debrief-view.tsx",import.meta.url),"utf8");
 assert.match(page,/latest\?\.key===a\.key/);
 assert.match(page,/buildPositionAssessmentDebrief/);
 assert.match(page,/PositionExamDebrief/);
 assert.doesNotMatch(view,/fetch\(|\.rpc\(|finish_exam_sitting|localStorage/);
 assert.match(faro,/plan\.timeline/);
 for(const locale of ["es","en","pt","fr"]){
  const copy=assessmentPlanCopyFor(locale);
  assert.ok(copy.position.title.length>8);
  assert.ok(copy.position.reviewPlan.length>25);
  assert.ok(copy.faro.reassess.length>25);
 }
});

