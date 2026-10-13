import {effectiveLearningPlan} from "../../../../lib/company-learning-server";
import LearningCompanion from "../../../components/learning-companion";
import StudyGuide from "../../../components/study-guide";
import LessonCheckpoint from "../../../components/lesson-checkpoint";
import LocalizedContent from "../../../components/localization/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase, getServerUser } from "../../../../lib/supabase-server";
import { getPassedLevelNumbers, isLevelIncludedInPlan, isLevelUnlocked } from "../../../../lib/learning";

import { ACTIVITY_KIND_LABELS, LESSON_STATE_LABELS, canCompleteLesson, isLessonUnlocked, lessonPercent, lessonState } from "../../../../lib/lesson-rules";
import { workspaceSandboxEnabled } from "../../../../lib/workspace-sandbox";

type PageProps = {
  params: Promise<{
    level: string;
    lesson: string;
  }>;
  searchParams: Promise<{
    completed?: string;
    exercise?: string;
  }>;
};

type Exercise = {
  id: number;
  prompt: string;
  options: string[];
  explanation: string | null;
  kind: string | null;
};

export default async function LessonPage({ params, searchParams }: PageProps) {
  const { level, lesson: lessonSlug } = await params;
  const { completed, exercise: exerciseResult } = await searchParams;
  const levelNumber = Number(level);

  if (!Number.isInteger(levelNumber) || levelNumber < 1) notFound();

  const supabase = await createServerSupabase();

  const {
    data: { user },
  } = await getServerUser();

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

  const { data: currentLesson } = await supabase
    .from("lessons")
    .select("id, slug, title, description, content, estimated_minutes, sort_order")
    .eq("level_id", currentLevel.id)
    .eq("slug", lessonSlug)
    .eq("status", "published")
    .single();

  if (!currentLesson) notFound();

  const { data: allLessons } = await supabase
    .from("lessons")
    .select("id, slug, title, sort_order")
    .eq("level_id", currentLevel.id)
    .eq("status", "published")
    .order("sort_order", { ascending: true });

  const lessons = allLessons ?? [];
  const currentIndex = lessons.findIndex((item: any) => item.id === currentLesson.id);
  const previousLesson = currentIndex > 0 ? lessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < lessons.length - 1
      ? lessons[currentIndex + 1]
      : null;

  const { data: progressRows, error: progressError } = await supabase
    .from("lesson_progress")
    .select("lesson_id, status, verified_at")
    .eq("user_id", user.id)
    .in("lesson_id", lessons.map((item: any) => item.id));

  if (progressError) throw new Error("ACADEMIC_PROGRESS_UNAVAILABLE");
  const completedLessons = new Set<number>(
    (progressRows ?? []).filter((row: any) => row.status === "completed").map((row: any) => Number(row.lesson_id))
  );
  const progress = (progressRows ?? []).find((row: any) => Number(row.lesson_id) === Number(currentLesson.id));

  // Same rule the server routes enforce: earlier lessons first; completed lessons stay open.
  if (!isLessonUnlocked(lessons.map((item: any) => Number(item.id)), completedLessons, Number(currentLesson.id))) {
    redirect(`/learn/${levelNumber}?locked=1`);
  }

  const { data: exerciseRows } = await supabase
    .from("exercises")
    .select("id, prompt, options, explanation, kind")
    .eq("lesson_id", currentLesson.id)
    .eq("status", "published")
    .order("sort_order", { ascending: true });

  const exercises = (exerciseRows ?? []) as Exercise[];
  const exerciseIds = exercises.map((item) => item.id);

  let attempts: any[] = [];

  if (exerciseIds.length > 0) {
    const { data, error: attemptError } = await supabase
      .from("exercise_attempts")
      .select("exercise_id, answer, is_correct, created_at")
      .eq("user_id", user.id)
      .in("exercise_id", exerciseIds)
      .order("created_at", { ascending: false });

    if (attemptError) throw new Error("ACADEMIC_PROGRESS_UNAVAILABLE");
    attempts = data ?? [];
  }

  const latestAttemptByExercise = new Map<number, any>();

  for (const attempt of attempts) {
    const exerciseId = Number(attempt.exercise_id);
    if (!latestAttemptByExercise.has(exerciseId)) {
      latestAttemptByExercise.set(exerciseId, attempt);
    }
  }

  // Draft-only reading checkpoint, deliberately separate from graded evidence.
  const checkpointEnabled = process.env.CODEZERO_ACADEMIC_PROGRESS_DRAFT === "1" && workspaceSandboxEnabled();
  const { data: readingCheckpoint, error: checkpointError } = checkpointEnabled
    ? await supabase.from("academic_lesson_checkpoints").select("reading_percent")
      .eq("user_id", user.id).eq("lesson_id", currentLesson.id).maybeSingle()
    : { data: null, error: null };

  const isCompleted = progress?.status === "completed";
  const passedExercises = new Set<number>(attempts.filter((item) => item.is_correct === true).map((item) => Number(item.exercise_id)));
  const evidence = {
    completed: isCompleted,
    total: exercises.length,
    attempted: latestAttemptByExercise.size,
    passed: passedExercises.size,
    viewing: true,
  };
  const state = lessonState(evidence);
  const percent = lessonPercent(evidence);
  const readyToComplete = canCompleteLesson(evidence);
  const isHistorical = isCompleted && !progress?.verified_at;
  const nextUnlocked = isCompleted;

  return (
    <LocalizedContent><main className="wrap">
      <div className="nav">
        <div>
          <span className="pill">
            NIVEL {currentLevel.level_number} · LECCIÓN {currentIndex + 1}
          </span>
          <h1 style={{ marginBottom: 8 }}>{currentLesson.title}</h1>
          <p className="muted" style={{ maxWidth: 760 }}>
            {currentLesson.description}
          </p>
        </div>

        <Link className="btn secondary" href={`/learn/${currentLevel.level_number}`}>
          Volver al nivel
        </Link>
      </div>

      {workspaceSandboxEnabled() && process.env.CODEZERO_TUTOR_PREVIEW === "1" && <p><Link className="btn secondary" href={`/tutor-preview?lesson=${currentLesson.id}`}>Revisar contexto del Tutor</Link></p>}

      <ol className="lesson-phases" aria-label="Fases de la lección">
        <li data-done="true"><b>A · Aprender</b><span className="muted">Estudia el contenido</span></li>
        <li data-done={evidence.attempted > 0 ? "true" : "false"}><b>B · Practicar</b><span className="muted">Resuelve las actividades</span></li>
        <li data-done={readyToComplete || isCompleted ? "true" : "false"}><b>C · Comprobar</b><span className="muted">Aprueba cada actividad</span></li>
        <li data-done={isCompleted ? "true" : "false"}><b>D · Avanzar</b><span className="muted">Completa y continúa</span></li>
      </ol>

      {completed === "1" && (
        <div className="card lesson-notice" role="status" style={{ marginBottom: 20 }}>
          <b>Lección completada.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            Tu progreso se guardó correctamente.
          </p>
        </div>
      )}

      {completed === "blocked" && !isCompleted && (
        <div className="card lesson-notice" role="alert" style={{ marginBottom: 20 }}>
          <b>Todavía no puedes completar esta lección.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            Aprueba cada actividad de práctica para completarla. Puedes intentarlo las veces que necesites.
          </p>
        </div>
      )}

      {exerciseResult === "correct" && (
        <div className="card lesson-notice" role="status" style={{ marginBottom: 20 }}>
          <b>Respuesta correcta.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            El intento se guardó en tu progreso.
          </p>
        </div>
      )}

      {exerciseResult === "incorrect" && (
        <div className="card lesson-notice" role="status" style={{ marginBottom: 20 }}>
          <b>Respuesta incorrecta.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            Revisa la explicación y vuelve a intentarlo cuando quieras.
          </p>
        </div>
      )}

      {exerciseResult === "invalid" && (
        <div className="card lesson-notice" role="alert" style={{ marginBottom: 20 }}>
          <b>Respuesta incompleta.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            Asigna una posición distinta a cada paso y vuelve a enviarla.
          </p>
        </div>
      )}

      {exerciseResult === "limit" && (
        <div className="card" style={{ marginBottom: 20 }}>
          <b>Alcanzaste el límite mensual de ejercicios de tu plan.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            La comprobación mínima de cada lección sigue disponible sin costo; el límite aplica solo a la práctica adicional.
          </p>
        </div>
      )}

      <div className="grid grid2">
        <article className="card">
          <div className="muted" style={{ marginBottom: 8 }}>
            {currentLesson.estimated_minutes} minutos estimados
          </div>

          <h2>Contenido</h2>
          <StudyGuide /><LearningCompanion level={levelNumber} />

          <p style={{ lineHeight: 1.75, whiteSpace: "pre-wrap" }}>
            {currentLesson.content}
          </p>
          {checkpointEnabled && !checkpointError && (
            <LessonCheckpoint lessonId={Number(currentLesson.id)}
              initialPercent={Number(readingCheckpoint?.reading_percent ?? 0)} />
          )}
          {checkpointEnabled && checkpointError && (
            <p role="alert" className="muted">Tu punto de lectura no está disponible todavía. El progreso verificado se conserva aparte.</p>
          )}

          <div style={{ marginTop: 28 }}>
            {isCompleted ? (
              <span className="pill">COMPLETADA</span>
            ) : readyToComplete ? (
              <form action="/api/lessons/complete" method="post">
                <input type="hidden" name="lesson_id" value={currentLesson.id} />
                <input type="hidden" name="level_number" value={currentLevel.level_number} />
                <input type="hidden" name="lesson_slug" value={currentLesson.slug} />
                <button className="btn" type="submit">
                  Completar lección
                </button>
              </form>
            ) : (
              <>
                <button className="btn" type="button" disabled aria-describedby="complete-requirement">
                  Completar lección
                </button>
                <p className="muted" id="complete-requirement" style={{ marginBottom: 0 }}>
                  Se habilita cuando apruebas cada actividad de práctica.{" "}
                  <a href="#practica" style={{ textDecoration: "underline" }}>Ir a la práctica</a>
                </p>
              </>
            )}
          </div>
        </article>

        <aside className="card">
          <h3>Tu avance</h3>
          <p>
            <span className="pill" data-lesson-state={state}>{LESSON_STATE_LABELS[state]}</span>
          </p>
          <p className="muted">
            Actividades aprobadas: {evidence.passed} de {evidence.total}
          </p>

          <div className="bar" role="progressbar" aria-label="Avance verificado de la lección" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} style={{ marginBottom: 8 }}>
            <i style={{ width: `${percent}%` }} />
          </div>
          <p className="muted" style={{ marginBottom: 24 }}>{percent}%</p>

          {isHistorical && (
            <p className="muted">
              Avance registrado antes de la comprobación por actividades. Se conserva sin cambios.
            </p>
          )}

          <div style={{ display: "grid", gap: 10 }}>
            {previousLesson && (
              <Link
                className="btn secondary"
                href={`/learn/${currentLevel.level_number}/${previousLesson.slug}`}
              >
                ← Lección anterior
              </Link>
            )}

            {nextLesson ? (
              nextUnlocked ? (
                <Link
                  className="btn secondary"
                  href={`/learn/${currentLevel.level_number}/${nextLesson.slug}`}
                >
                  Siguiente lección →
                </Link>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  La siguiente lección se abre al completar esta.
                </p>
              )
            ) : (
              <Link className="btn secondary" href="/dashboard">
                Volver a Mi Garciloga
              </Link>
            )}
          </div>
        </aside>
      </div>

      {exercises.length > 0 && (
        <section id="practica" style={{ marginTop: 32 }}>
          <span className="pill">PRÁCTICA</span>
          <h2>Comprueba lo aprendido</h2>
          <p className="muted">
            Cada actividad se califica al enviarla. Si fallas, lee la explicación y vuelve a intentarlo; la comprobación de la lección no consume tu límite de ejercicios.
          </p>

          <div style={{ display: "grid", gap: 18 }}>
            {exercises.map((exercise) => {
              const latestAttempt = latestAttemptByExercise.get(exercise.id);
              const labels = ["A", "B", "C", "D"];
              const passed = passedExercises.has(exercise.id);

              return (
                <div className="card" key={exercise.id} id={`exercise-${exercise.id}`}>
                  <p style={{ marginTop: 0 }}>
                    <span className="pill" data-activity-state={passed ? "passed" : latestAttempt ? "retry" : "pending"}>
                      {passed ? "Aprobada" : latestAttempt ? "Vuelve a intentarlo" : "Sin intentar"}
                    </span>{" "}
                    <span className="muted">{ACTIVITY_KIND_LABELS[exercise.kind ?? "multiple_choice"] ?? ACTIVITY_KIND_LABELS.multiple_choice}</span>
                  </p>
                  <h3 style={{ marginTop: 0 }}>{exercise.prompt}</h3>

                  {latestAttempt && (
                    <p className="muted">
                      Último intento: {latestAttempt.is_correct ? "Correcto" : "Incorrecto"}
                    </p>
                  )}

                  {passed && (
                    <p className="muted">
                      Ya aprobaste esta actividad. Repetirla cuenta como práctica adicional de tu plan.
                    </p>
                  )}

                  <form action="/api/exercises/submit" method="post">
                    <input type="hidden" name="exercise_id" value={exercise.id} />
                    <input type="hidden" name="level_number" value={currentLevel.level_number} />
                    <input type="hidden" name="lesson_slug" value={currentLesson.slug} />

                    {exercise.kind === "order_steps" ? (
                      <fieldset style={{ display: "grid", gap: 10, margin: "18px 0", border: 0, padding: 0 }}>
                        <legend className="muted">Indica la posición de cada paso, del 1 al 4.</legend>
                        {exercise.options.map((option, index) => (
                          <label key={`${exercise.id}-${index}`} className="activity-step">
                            <select name={`position_${labels[index]}`} required defaultValue="">
                              <option value="" disabled>—</option>
                              {[1, 2, 3, 4].map((position) => (
                                <option key={position} value={position}>{position}</option>
                              ))}
                            </select>
                            <span>{option}</span>
                          </label>
                        ))}
                      </fieldset>
                    ) : (
                    <div style={{ display: "grid", gap: 10, margin: "18px 0" }}>
                      {exercise.options.map((option, index) => (
                        <label
                          key={`${exercise.id}-${index}`}
                          style={{
                            display: "flex",
                            gap: 10,
                            alignItems: "flex-start",
                            padding: 12,
                            border: "1px solid var(--user-border,#e5e9f0)",
                            borderRadius: 12,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="radio"
                            name="answer"
                            value={labels[index]}
                            required
                          />
                          <span>
                            <b>{labels[index]}.</b> {option}
                          </span>
                        </label>
                      ))}
                    </div>
                    )}

                    <button className="btn" type="submit">
                      Enviar respuesta
                    </button>
                  </form>

                  {latestAttempt && exercise.explanation && (
                    <div style={{ marginTop: 18 }} role="note">
                      <b>Explicación</b>
                      <p className="muted" style={{ marginBottom: 0 }}>
                        {exercise.explanation}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {process.env.CODEZERO_PRACTICE_PREVIEW === "1" && <section className="card" style={{ marginTop: 24 }}>
        <h2>Explora la práctica guiada</h2>
        <p>Muestras opcionales en revisión; su resultado no modifica tu calificación ni tu avance.</p>
        <Link className="btn secondary" href={`/practice-preview?level=${currentLevel.level_number}`}>Abrir muestras de práctica</Link>
      </section>}
    </main></LocalizedContent>
  );
}

