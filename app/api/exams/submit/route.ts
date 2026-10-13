import { NextResponse } from "next/server";
import { maybeIssueWorkspaceDiploma } from "../../../../lib/workspace-diploma-server";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../lib/admin";
import {gradeNumericVariant} from "../../../../lib/assessment-variants";
import { resolveSittingAnswers } from "../../../../lib/exam-sitting";
import { hasCompletedEveryPublishedLesson, matchesRecordedExamOutcome } from "../../../../lib/academic-exam-eligibility";
import { isUuid } from "../../../../lib/workspace-sandbox";
import { canAccessLevel, getExamLevel } from "../../../../lib/access";
import { isTrustedBrowserRequest } from "../../../../lib/security";
import { consumeRateLimit } from "../../../../lib/rate-limit";

import { boundedForm, FORM_LIMIT_BYTES } from "../../../../lib/bounded-form";
export async function POST(req: Request) {
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return NextResponse.redirect(new URL("/login", req.url), 303);

  const rate = await consumeRateLimit(`exam:${user.id}`, 6, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) } }
    );
  }

  const formData = await boundedForm(req, FORM_LIMIT_BYTES).catch(() => null);

  if (!formData) return new Response(null, { status: 413 });
  const examId = Number(formData.get("exam_id"));

  if (!Number.isSafeInteger(examId) || examId <= 0) {
    return NextResponse.json({ error: "INVALID_EXAM" }, { status: 400 });
  }

  const resolved = await getExamLevel(examId);
  if (!resolved) {
    return NextResponse.json({ error: "EXAM_NOT_FOUND" }, { status: 404 });
  }

  const { exam, levelNumber } = resolved;
  if (!(await canAccessLevel(user.id, levelNumber))) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const admin = createAdminSupabase();
  const sittingId = formData.get("sitting_id");
  if (!isUuid(sittingId)) return NextResponse.json({error:"RELOAD_EXAM"},{status:400});
  const {data:sitting,error:sittingError}=await admin.from("exam_sittings").select("id,exam_id,variant,expires_at,attempt_id").eq("id",sittingId).eq("user_id",user.id).eq("exam_id",examId).maybeSingle();
  if(sittingError||!sitting)return NextResponse.json({error:"SITTING_UNAVAILABLE"},{status:409});
  if(sitting.attempt_id){
    const {data:previous,error:previousError}=await supabase.from("exam_attempts").select("passed").eq("id",sitting.attempt_id).eq("user_id",user.id).maybeSingle();
    if(previousError||!previous)return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});
    return NextResponse.redirect(new URL(`/learn/${levelNumber}/exam?result=${previous.passed?'passed':'failed'}`,req.url),303);
  }
  if(!Number.isFinite(Date.parse(sitting.expires_at)) || Date.parse(sitting.expires_at)<=Date.now())return NextResponse.json({error:"RELOAD_EXAM"},{status:409});

  // Level numbers repeat across professional courses. Bind all evidence to the
  // exact published level attached to the authenticated exam, never a number-only
  // lookup that might resolve a different course.
  const { data: currentLevel, error: currentLevelError } = await admin
    .from("levels")
    .select("id")
    .eq("id", exam.level_id)
    .eq("status", "published")
    .single();
  if(currentLevelError || !currentLevel || Number(currentLevel.id) !== Number(exam.level_id))
    return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});

  const { data: lessons, error: lessonsError } = await admin
    .from("lessons")
    .select("id")
    .eq("level_id", currentLevel.id)
    .eq("status", "published");
  if(lessonsError||!Array.isArray(lessons))return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});

  const lessonIds = (lessons ?? []).map((x: any) => Number(x.id));
  if (lessonIds.length === 0) {
    return NextResponse.json({ error: "NO_LESSONS" }, { status: 409 });
  }

  const { data: completedRows, error: completedError } = await supabase
    .from("lesson_progress")
    .select("lesson_id")
    .eq("user_id", user.id)
    .eq("status", "completed")
    .in("lesson_id", lessonIds);

  if(completedError||!Array.isArray(completedRows))return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});
  if (!hasCompletedEveryPublishedLesson(lessonIds,completedRows.map(row=>Number(row.lesson_id)))) {
    return NextResponse.json({ error: "LESSONS_INCOMPLETE" }, { status: 409 });
  }

  const { data: project, error: projectError } = await admin
    .from("level_projects")
    .select("id")
    .eq("level_id", currentLevel.id)
    .eq("status", "published")
    .maybeSingle();
  // A failed project read must never mean the exam has no mandatory project.
  if(projectError)return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});

  if (project) {
    const { data: approved, error: approvedError } = await supabase
      .from("project_submissions")
      .select("id")
      .eq("user_id", user.id)
      .eq("project_id", project.id)
      .eq("status", "approved")
      .limit(1)
      .maybeSingle();

    if(approvedError)return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});
    if (!approved) {
      return NextResponse.json({ error: "PROJECT_NOT_APPROVED" }, { status: 409 });
    }
  }

  const { data: questions, error: questionsError } = await admin
    .from("exam_questions")
    .select("id")
    .eq("exam_id", examId);
  if(questionsError||!Array.isArray(questions))return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});

  const questionIds = (questions ?? []).map((q: any) => Number(q.id));
  if (questionIds.length === 0) {
    return NextResponse.json({ error: "NO_QUESTIONS" }, { status: 409 });
  }

  const { data: solutions, error: solutionsError } = await admin
    .from("exam_solutions")
    .select("question_id, correct_answer")
    .in("question_id", questionIds);
  if(solutionsError||!Array.isArray(solutions))return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});

  const solutionMap = new Map<number, string>(
    (solutions ?? []).map((s: any) => [Number(s.question_id), String(s.correct_answer)])
  );

  if (solutionMap.size !== questionIds.length) {
    return NextResponse.json({ error: "SOLUTIONS_INCOMPLETE" }, { status: 500 });
  }

  const displayed=Object.fromEntries(questionIds.map(id=>[String(id),String(formData.get(`q_${id}`)??'')]));
  let answerMap:Record<string,string>;
  try {answerMap=resolveSittingAnswers(sitting.variant.mapping,displayed);}catch{return NextResponse.json({error:"INVALID_ANSWERS"},{status:400});}
  if(Object.keys(answerMap).length!==questionIds.length||questionIds.some(id=>!answerMap[String(id)]))return NextResponse.json({error:"RELOAD_EXAM"},{status:409});
  let correct = 0;

  for (const questionId of questionIds) {
    const answer = answerMap[String(questionId)];
    if (answer === solutionMap.get(questionId)) correct += 1;
  }

  let totalQuestions=questionIds.length;
  if(sitting.variant.numeric){
    const raw=formData.get("q_numeric");
    try{if(gradeNumericVariant(sitting.variant.numeric,raw))correct+=1;}catch{return NextResponse.json({error:"INVALID_NUMERIC_ANSWER"},{status:400});}
    answerMap._numeric=String(raw);totalQuestions+=1;
  }
  const score = Math.round((correct / totalQuestions) * 100);
  const passed = score >= Number(exam.passing_score);

  const {data:finished,error}=await admin.rpc("finish_exam_sitting",{p_user:user.id,p_sitting:sittingId,p_score:score,p_passed:passed,p_answers:answerMap});
  if(error||!finished)return NextResponse.json({error:"EXAM_NOT_SAVED"},{status:500});
  if(finished.status==='limit')return NextResponse.redirect(new URL(`/learn/${levelNumber}/exam?result=limit`,req.url),303);
  if(finished.status==='replay'){
    const {data:previous,error:previousError}=await supabase.from('exam_attempts').select('passed').eq('id',finished.attempt_id).eq('user_id',user.id).maybeSingle();
    if(previousError||!previous)return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});
    return NextResponse.redirect(new URL(`/learn/${levelNumber}/exam?result=${previous.passed?'passed':'failed'}`,req.url),303);
  }
  // The existing PostgreSQL RPC declares only submitted, replay and limit.
  // Unknown outcomes must never be treated as a successful exam or trigger awards.
  if(finished.status!=='submitted' || !Number.isSafeInteger(finished.attempt_id) || finished.attempt_id<=0)
    return NextResponse.json({error:"EXAM_NOT_SAVED"},{status:503});
  const {data:recorded,error:recordedError}=await admin.from("exam_attempts")
    .select("id,score,passed").eq("id",finished.attempt_id).eq("user_id",user.id).eq("exam_id",examId).maybeSingle();
  if(recordedError||!recorded)
    return NextResponse.json({error:"ACADEMIC_PROGRESS_UNAVAILABLE"},{status:503});
  if(!matchesRecordedExamOutcome({attemptId:finished.attempt_id,score,passed},recorded))
    return NextResponse.json({error:"EXAM_RESULT_MISMATCH"},{status:503});

  // Only the matching, persisted exam attempt can unlock a diploma.
  if (recorded.passed) await maybeIssueWorkspaceDiploma(user.id,levelNumber);
  if (recorded.passed && levelNumber === 15) {
    await admin.from("certificates").upsert(
      {
        user_id: user.id,
        certificate_type: "codezero-complete",
        title: "Garciloga · Programa completo",
        metadata: { completed_levels: 15, final_exam_score: score },
      },
      { onConflict: "user_id,certificate_type" }
    );
  }

  return NextResponse.redirect(
    new URL(
      `/learn/${levelNumber}/exam?result=${passed ? "passed" : "failed"}`,
      req.url
    ),
    303
  );
}


