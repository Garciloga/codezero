import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {hasCompletedEveryPublishedLesson} from "../lib/academic-exam-eligibility.ts";

const route = () => readFileSync(new URL("../app/api/exams/submit/route.ts", import.meta.url), "utf8");

test("final exam eligibility requires a unique completed ID for each published lesson", () => {
  assert.equal(hasCompletedEveryPublishedLesson([11,12,13],[11,12,13]),true);
  assert.equal(hasCompletedEveryPublishedLesson([11,12,13],[13,11,12,100]),true);
  assert.equal(hasCompletedEveryPublishedLesson([11,12,13],[11,11,11]),false);
  assert.equal(hasCompletedEveryPublishedLesson([11,12,13],[11,12]),false);
  assert.equal(hasCompletedEveryPublishedLesson([11,12,13],[]),false);
  assert.equal(hasCompletedEveryPublishedLesson([],[]),false);
  assert.equal(hasCompletedEveryPublishedLesson([11,11],[11]),false);
  assert.equal(hasCompletedEveryPublishedLesson([0,11],[0,11]),false);
  assert.equal(hasCompletedEveryPublishedLesson([Number.NaN,11],[11]),false);
  assert.equal(hasCompletedEveryPublishedLesson([Number.MAX_SAFE_INTEGER+1],[Number.MAX_SAFE_INTEGER+1]),false);
});

test("final exam endpoint refuses unavailable prerequisites before finish/grade", () => {
  const s=route();
  for (const name of ["currentLevelError","lessonsError","completedError","projectError","approvedError","questionsError","solutionsError"]) {
    assert.match(s,new RegExp("if\\(" + name + "(?:\\|\\||\\))"));
  }
  assert.match(s,/hasCompletedEveryPublishedLesson\(lessonIds,completedRows\.map/);
  assert.doesNotMatch(s,/completedRows\?\.length/);
  const query=s.indexOf('from("level_projects")');
  const guard=s.indexOf('if(projectError)');
  const approved=s.indexOf('from("project_submissions")');
  const grade=s.indexOf('const score = Math.round');
  const finish=s.indexOf('rpc("finish_exam_sitting"');
  const cert=s.indexOf('maybeIssueWorkspaceDiploma');
  assert.ok(query >= 0 && guard > query && guard < approved && approved < grade && grade < finish);
  // The imported helper is the only branch using completion evidence to unlock an exam.
  assert.ok(s.indexOf('hasCompletedEveryPublishedLesson(') < finish);
});

test("exam attempts reject invalid identifiers, expired sittings and unknown replay status",()=>{
 const s=route();
 assert.match(s,/Number\.isSafeInteger\(examId\) \|\| examId <= 0/);
 assert.match(s,/!Number\.isFinite\(Date\.parse\(sitting\.expires_at\)\)/);
 assert.equal((s.match(/if\(previousError\|\|!previous\)/g)||[]).length,2);
 assert.match(s,/error:"ACADEMIC_PROGRESS_UNAVAILABLE"/);
});
