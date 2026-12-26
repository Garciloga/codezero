/** AC-02: contrato del historial de repaso. Eventos autodeclarados; no acreditan competencias. */
export const PRACTICE_REVIEW_SAMPLES = ["handoff","python-output","python-error","sql-filter","support-note","safe-webhook","api-11","api-12","api-13","api-14","api-15"] as const;
export const PRACTICE_REVIEW_OUTCOMES = ["passed","reviewed"] as const;
export type PracticeReviewEvent = { sample: (typeof PRACTICE_REVIEW_SAMPLES)[number]; outcome: (typeof PRACTICE_REVIEW_OUTCOMES)[number]; requestId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validPracticeReview(value: unknown): value is PracticeReviewEvent {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).sort().join(",") === "outcome,requestId,sample"
    && (PRACTICE_REVIEW_SAMPLES as readonly unknown[]).includes(v.sample)
    && (PRACTICE_REVIEW_OUTCOMES as readonly unknown[]).includes(v.outcome)
    && typeof v.requestId === "string" && UUID.test(v.requestId);
}
