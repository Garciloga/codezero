import { createServerSupabase } from "./supabase-server";
import { createAdminSupabase } from "./admin";

/**
 * Level numbers repeat across courses (unique key is course_id + level_number,
 * issue #86). /learn/[level], level progress and diplomas belong to this course.
 */
export const CORE_COURSE_SLUG = "codezero";

// Server catalog read: resolving the id must not depend on a learner-facing courses policy.
export async function coreCourseId() {
  const { data } = await createAdminSupabase().from("courses").select("id").eq("slug", CORE_COURSE_SLUG).eq("status", "published").maybeSingle();
  return data ? Number(data.id) : null;
}

export async function getPassedLevelNumbers(userId: string) {
  const supabase = await createServerSupabase();
  const courseId = await coreCourseId();
  if (courseId === null) return new Set<number>();

  const { data: exams } = await supabase
    .from("level_exams")
    .select("id, level_id");

  if (!exams || exams.length === 0) return new Set<number>();

  const { data: levels } = await supabase
    .from("levels")
    .select("id, level_number")
    .eq("course_id", courseId);

  const levelNumberById = new Map<number, number>();
  for (const level of levels ?? []) {
    levelNumberById.set(Number(level.id), Number(level.level_number));
  }

  const { data: attempts } = await supabase
    .from("exam_attempts")
    .select("exam_id, passed")
    .eq("user_id", userId)
    .eq("passed", true);

  const examLevel = new Map<number, number>();
  for (const exam of exams) {
    const levelNumber = levelNumberById.get(Number(exam.level_id));
    if (levelNumber) examLevel.set(Number(exam.id), levelNumber);
  }

  const passed = new Set<number>();
  for (const attempt of attempts ?? []) {
    const levelNumber = examLevel.get(Number(attempt.exam_id));
    if (levelNumber) passed.add(levelNumber);
  }

  return passed;
}

export { isLevelUnlocked, isLevelIncludedInPlan } from "./learning-rules";
