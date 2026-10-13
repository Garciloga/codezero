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


/**
 * A grade is effective for certificate decisions only after the academic RPC
 * persisted the precise attempt, score and pass/fail decision for that learner.
 * The caller must read this row under the authenticated user and exam scope.
 */
export function matchesRecordedExamOutcome(
  expected: { attemptId: number; score: number; passed: boolean },
  recorded: { id: number; score: number; passed: boolean } | null | undefined,
): boolean {
  return !!recorded &&
    Number.isSafeInteger(expected.attemptId) && expected.attemptId > 0 &&
    Number.isInteger(expected.score) && expected.score >= 0 && expected.score <= 100 &&
    typeof expected.passed === "boolean" &&
    recorded.id === expected.attemptId &&
    recorded.score === expected.score &&
    recorded.passed === expected.passed;
}
