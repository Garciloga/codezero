import { createAdminSupabase } from "./admin";
import { isLessonUnlocked } from "./lesson-rules";

/**
 * Authoritative academic evidence. Never reinterpret a failed database read as
 * "no progress", an unlocked lesson, or missing published exercises.
 * A duplicated published lesson position must be repaired editorially instead
 * of using database-dependent ordering for academic access.
 */
export async function lessonGate(userId: string, lessonId: number, levelId: number) {
  const admin = createAdminSupabase();
  const { data: lessonRows, error: lessonError } = await admin.from("lessons")
    .select("id, sort_order").eq("level_id", levelId).eq("status", "published")
    .order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (lessonError || !Array.isArray(lessonRows)) throw new Error("ACADEMIC_PROGRESS_UNAVAILABLE");

  const positions = new Set<number>();
  for (const row of lessonRows) {
    const position = Number(row.sort_order);
    if (!Number.isSafeInteger(position) || positions.has(position)) {
      throw new Error("ACADEMIC_LESSON_ORDER_INVALID");
    }
    positions.add(position);
  }
  const ordered = lessonRows.map((row) => Number(row.id));
  const { data: progressRows, error: progressError } = ordered.length
    ? await admin.from("lesson_progress").select("lesson_id, status")
      .eq("user_id", userId).in("lesson_id", ordered)
    : { data: [] as { lesson_id: number; status: string }[], error: null };
  if (progressError || !Array.isArray(progressRows)) throw new Error("ACADEMIC_PROGRESS_UNAVAILABLE");

  const completed = new Set<number>(progressRows
    .filter((row) => row.status === "completed")
    .map((row) => Number(row.lesson_id)));
  const { data: exerciseRows, error: exerciseError } = await admin.from("exercises")
    .select("id").eq("lesson_id", lessonId).eq("status", "published");
  if (exerciseError || !Array.isArray(exerciseRows)) throw new Error("ACADEMIC_PROGRESS_UNAVAILABLE");
  const exerciseIds = exerciseRows.map((row) => Number(row.id));
  const { data: attemptRows, error: attemptError } = exerciseIds.length
    ? await admin.from("exercise_attempts").select("exercise_id, is_correct")
      .eq("user_id", userId).in("exercise_id", exerciseIds)
    : { data: [] as { exercise_id: number; is_correct: boolean }[], error: null };
  if (attemptError || !Array.isArray(attemptRows)) throw new Error("ACADEMIC_PROGRESS_UNAVAILABLE");

  const attempted = new Set<number>(), passed = new Set<number>();
  for (const row of attemptRows) {
    attempted.add(Number(row.exercise_id));
    if (row.is_correct === true) passed.add(Number(row.exercise_id));
  }
  return {
    unlocked: isLessonUnlocked(ordered, completed, lessonId),
    completed: completed.has(lessonId),
    total: exerciseIds.length,
    attempted: attempted.size,
    passed: passed.size,
    passedIds: passed,
  };
}
