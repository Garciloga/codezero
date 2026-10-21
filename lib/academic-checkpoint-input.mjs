/** A checkpoint is a reading marker, never a graded score. Fail closed on ambiguous form data. */
export function parseAcademicCheckpointForm(form) {
  const keys = [...form.keys()];
  if (keys.length !== 2 || keys.some(key => key !== "lesson_id" && key !== "reading_percent")) {
    return null;
  }
  const ids = form.getAll("lesson_id");
  const percents = form.getAll("reading_percent");
  if (ids.length !== 1 || percents.length !== 1 ||
      typeof ids[0] !== "string" || typeof percents[0] !== "string") {
    return null;
  }
  // Do not coerce blanks, whitespace, decimal fractions, signs, hex or exponent notation.
  if (!/^[1-9][0-9]*$/.test(ids[0]) || !/^(?:0|[1-9][0-9]?)$/.test(percents[0])) {
    return null;
  }
  const lessonId = Number(ids[0]);
  const readingPercent = Number(percents[0]);
  if (!Number.isSafeInteger(lessonId) || readingPercent > 99) return null;
  return { lessonId, readingPercent };
}

