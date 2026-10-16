/** Parse only explicit, unique, canonical answer choices from a submitted form.
 * Do not let FormData.get() silently select a first value from conflicting inputs.
 * The catalog controls the number of questions and the valid choice indexes.
 */
export function readTrainingDecisions(
  form: FormData,
  questions: readonly {options: readonly string[]}[],
): number[] | null {
  if (!Array.isArray(questions)) return null;
  const answers: number[] = [];
  for (let index = 0; index < questions.length; index++) {
    const values = form.getAll('decision_' + index);
    if (values.length !== 1 || typeof values[0] !== 'string') return null;
    const text = values[0];
    if (!/^(0|[1-9][0-9]*)$/.test(text)) return null;
    const answer = Number(text);
    const options = questions[index]?.options;
    if (!Array.isArray(options) || !Number.isSafeInteger(answer) || answer >= options.length) return null;
    answers.push(answer);
  }
  return answers;
}
