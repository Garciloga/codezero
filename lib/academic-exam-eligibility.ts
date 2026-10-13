/**
 * Completion evidence for a final exam must be matched by distinct lesson IDs.
 * Counting rows is unsafe when imported histories contain duplicates.
 * This pure function does not grant entitlement or award a certificate.
 */
export function hasCompletedEveryPublishedLesson(
  lessonIds: readonly number[],
  completedLessonIds: readonly number[],
): boolean {
  if (!lessonIds.length || new Set(lessonIds).size !== lessonIds.length ||
      lessonIds.some(id => !Number.isSafeInteger(id) || id <= 0)) return false;
  const completed = new Set(completedLessonIds.filter(id => Number.isSafeInteger(id) && id > 0));
  return lessonIds.every(id => completed.has(id));
}
