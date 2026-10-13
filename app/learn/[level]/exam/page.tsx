import {effectiveLearningPlan} from "../../../../lib/company-learning-server";
import LocalizedContent from "../../../components/localization/server";
import TechnicalExamFollowup from "../../../components/technical-exam-followup";
import {localeContext} from "../../../../lib/localization/server";
import AssessmentProtection from "../../../components/assessment-protection";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { getPassedLevelNumbers, isLevelIncludedInPlan, isLevelUnlocked } from "../../../../lib/learning";

import { createAdminSupabase } from "../../../../lib/admin";
import { createExamSitting } from "../../../../lib/exam-sitting";
import {createAssessmentVariant,publicAssessmentVariant} from "../../../../lib/assessment-variants";
import { randomBytes, randomUUID } from "node:crypto";

type PageProps = {
  params: Promise<{ level: string }>;
  searchParams: Promise<{ result?: string }>;
};

export default async function ExamPage({ params, searchParams }: PageProps) {
  const { level } = await params;
  const { result } = await searchParams;
  const levelNumber = Number(level);

  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > 15) notFound();

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, plan_name")
    .eq("id", user.id)
    .single();

  if (!isLevelIncludedInPlan(levelNumber, await effectiveLearningPlan(user.id,profile?.plan_name ?? "free"), profile?.role)) {
    redirect("/pricing");
  }

  const passedLevels = await getPassedLevelNumbers(user.id);
  if (!isLevelUnlocked(levelNumber, passedLevels)) {
    redirect("/dashboard");
  }

  const { data: currentLevel } = await supabase
    .from("levels")
    .select("id, level_number, title")
    .eq("level_number", levelNumber)
    .single();

  if (!currentLevel) notFound();

  const { data: lessons } = await supabase
    .from("lessons")
    .select("id")
    .eq("level_id", currentLevel.id)
    .eq("status", "published");

  const lessonIds = (lessons ?? []).map((x: any) => x.id);
  let completed = 0;

  if (lessonIds.length > 0) {
    const { data: rows } = await supabase
      .from("lesson_progress")
      .select("lesson_id")
      .eq("user_id", user.id)
      .eq("status", "completed")
      .in("lesson_id", lessonIds);
    completed = rows?.length ?? 0;
  }

  if (lessonIds.length === 0 || completed < lessonIds.length) {
    redirect(`/learn/${levelNumber}`);
  }

  const { data: project } = await supabase
    .from("level_projects")
    .select("id")
    .eq("level_id", currentLevel.id)
    .eq("status", "published")
    .maybeSingle();

  if (project) {
    const { data: submissions } = await supabase
      .from("project_submissions")
      .select("id")
      .eq("user_id", user.id)
      .eq("project_id", project.id)
      .eq("status", "approved")
      .limit(1);

    if ((submissions?.length ?? 0) === 0) {
      redirect(`/learn/${levelNumber}/project`);
    }
  }

  const { data: exam } = await supabase
    .from("level_exams")
    .select("id, title, description, passing_score")
    .eq("level_id", currentLevel.id)
    .eq("status", "published")
    .single();

  if (!exam) notFound();

  const { data: questionBank, error: questionsError } = await supabase
    .from("exam_questions")
    .select("id, prompt, options, sort_order")
    .eq("exam_id", exam.id)
    .order("sort_order", { ascending: true });

  if (questionsError || !questionBank?.length) throw new Error("EXAM_UNAVAILABLE");
  const sittingId = randomUUID();
  const numeric = [2,6].includes(levelNumber) ? createAssessmentVariant(randomBytes(32).toString("hex"),sittingId) : null;
  const variant = {...createExamSitting(questionBank),...(numeric?{numeric}:{} )};
  const numericPublic = numeric ? publicAssessmentVariant(numeric) : null;
  const {error:sittingError}=await createAdminSupabase().from("exam_sittings").insert({id:sittingId,user_id:user.id,exam_id:exam.id,variant});
  if(sittingError)throw new Error("EXAM_UNAVAILABLE");
  const questions=variant.questions;

  const { data: attempts } = await supabase
    .from("exam_attempts")
    .select("score, passed, created_at")
    .eq("user_id", user.id)
    .eq("exam_id", exam.id)
    .order("created_at", { ascending: false })
    .limit(1);

  const latest = attempts?.[0];
  const levelAlreadyPassed = passedLevels.has(levelNumber);
  const {locale}=await localeContext();

  return (
    <LocalizedContent><main className="wrap">
      <div className="nav">
        <div>
          <span className="pill">EVALUACIÓN · NIVEL {levelNumber}</span>
          <h1>{exam.title}</h1>
          <p className="muted">{exam.description}</p>
        </div>
        <Link className="btn secondary" href={`/learn/${levelNumber}`}>Volver al nivel</Link>
      </div>

      {result && (
        <div className="card" style={{ marginBottom: 20 }}>
          <b>{result === "passed" ? "Evaluación aprobada" : result === "failed" ? "Evaluación no aprobada" : "No fue posible enviar la evaluación"}</b>
          {latest?.score != null && <p className="muted" style={{ marginBottom: 0 }}>Puntuación registrada: {latest.score}%</p>}
        </div>
      )}

      {process.env.GARCILOGA_ASSESSMENT_DEBRIEF==="1"&&(result==="passed"||result==="failed")&&latest?.score!=null&&<TechnicalExamFollowup level={levelNumber} locale={locale}/>}
      {levelAlreadyPassed && (
        <div className="card" style={{ marginBottom: 20 }}>
          <b>Nivel aprobado.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            Tu mejor avance ya permite desbloquear el siguiente nivel.
          </p>
        </div>
      )}

      <AssessmentProtection><form action="/api/exams/submit" method="post">
        <input type="hidden" name="exam_id" value={exam.id} />
        <input type="hidden" name="sitting_id" value={sittingId} />
        <p>Las preguntas y opciones cambian de orden en cada intento. Este formulario es válido por dos horas. Resuelve la evaluación por tu cuenta.</p>
        <input type="hidden" name="level_number" value={levelNumber} />

        <div style={{ display: "grid", gap: 18 }}>
          {(questions ?? []).map((question: any, qIndex: number) => (
            <fieldset className="card" key={question.id} style={{ border: "1px solid #e5e9f0" }}>
              <legend style={{ fontWeight: 700, padding: "0 6px" }}>{qIndex + 1}. {question.prompt}</legend>
              <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                {(question.options ?? []).map((option: string, index: number) => {
                  const labels = ["A", "B", "C", "D"];
                  return (
                    <label key={index} style={{ display: "flex", gap: 10, padding: 12, border: "1px solid #e5e9f0", borderRadius: 12 }}>
                      <input type="radio" name={`q_${question.id}`} value={labels[index]} required />
                      <span><b>{labels[index]}.</b> {option}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        {numericPublic && <fieldset className="card" style={{marginTop:18}}><legend>Aplicación con datos variables</legend><p>{numericPublic.prompt}</p><label htmlFor="q-numeric">Total de asientos activos</label><input id="q-numeric" name="q_numeric" type="number" min={0} max={99} step={1} required/><p className="muted">Comprueba tu cálculo con un filtro y una suma. Los datos cambian en cada intento.</p></fieldset>}

        <div style={{ marginTop: 20 }}>
          <button className="btn" type="submit">Enviar evaluación</button>
        </div>
      </form></AssessmentProtection>
    </main></LocalizedContent>
  );
}



