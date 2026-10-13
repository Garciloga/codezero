import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {hasCompletedEveryPublishedLesson,matchesRecordedExamOutcome} from "../lib/academic-exam-eligibility.ts";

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
    assert.match(s,new RegExp("if\\(" + name + "\\s*(?:\\|\\||\\))"));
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

test("certification requires the exact persisted exam attempt and grading result",()=>{
 const expected={attemptId:503,score:85,passed:true};
 assert.equal(matchesRecordedExamOutcome(expected,{id:503,score:85,passed:true}),true);
 assert.equal(matchesRecordedExamOutcome({...expected,passed:false},{id:503,score:85,passed:false}),true);
 assert.equal(matchesRecordedExamOutcome(expected,{id:503,score:85,passed:false}),false);
 assert.equal(matchesRecordedExamOutcome(expected,{id:503,score:80,passed:true}),false);
 assert.equal(matchesRecordedExamOutcome(expected,{id:504,score:85,passed:true}),false);
 assert.equal(matchesRecordedExamOutcome(expected,null),false);
 assert.equal(matchesRecordedExamOutcome({...expected,attemptId:0},{id:0,score:85,passed:true}),false);
 assert.equal(matchesRecordedExamOutcome({...expected,attemptId:1.5},{id:1.5,score:85,passed:true}),false);
 assert.equal(matchesRecordedExamOutcome({...expected,score:101},{id:503,score:101,passed:true}),false);
 assert.equal(matchesRecordedExamOutcome({...expected,score:NaN},{id:503,score:NaN,passed:true}),false);
 assert.equal(matchesRecordedExamOutcome({...expected,passed:"true"},{id:503,score:85,passed:"true"}),false);
});

test("an exam is scoped by its own level ID, never by the level number of another course",()=>{
 const s=route();
 assert.match(s,/\.eq\("id", exam\.level_id\)/);
 assert.match(s,/Number\(currentLevel\.id\) !== Number\(exam\.level_id\)/);
 assert.doesNotMatch(s,/\.eq\("level_number", levelNumber\)/);
 const level=s.indexOf('eq("id", exam.level_id)');
 const lessons=s.indexOf('from("lessons")');
 const project=s.indexOf('from("level_projects")');
 assert.ok(level>=0 && lessons>level && project>lessons);
});

test("awards follow only submitted RPC status and a matching persisted attempt",()=>{
 const s=route();
 const rpc=s.indexOf('rpc("finish_exam_sitting"');
 const status=s.indexOf("finished.status!=='submitted'");
 const read=s.indexOf('from("exam_attempts")',status);
 const match=s.indexOf('matchesRecordedExamOutcome(',status);
 const award=s.indexOf("if (recorded.passed) await maybeIssueWorkspaceDiploma");
 assert.ok(rpc>0 && status>rpc && read>status && match>read && award>match);
 assert.match(s,/finished\.status!=='submitted' \|\| !Number\.isSafeInteger\(finished\.attempt_id\)/);
 assert.match(s,/if\(recordedError\|\|!recorded\)/);
 assert.match(s,/\.eq\("user_id",user\.id\)\.eq\("exam_id",examId\)/);
 assert.match(s,/if \(recorded\.passed && levelNumber === 15\)/);
 // Database function has exactly the statuses the route accepts.
 const rpcSource=readFileSync(new URL("../supabase/migrations/20261007174240_production_learning_integrations.sql",import.meta.url),"utf8");
 assert.match(rpcSource,/jsonb_build_object\('status','submitted','attempt_id',a\)/);
 assert.match(rpcSource,/jsonb_build_object\('status','replay','attempt_id',s\.attempt_id\)/);
 assert.match(rpcSource,/jsonb_build_object\('status','limit'\)/);
});
