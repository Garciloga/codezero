/** Release gate: schema and tenant permissions must be verified before exposing the module. */
export function performanceReviewsEnabled(): boolean {
  return process.env.GARCILOGA_PERFORMANCE_REVIEWS === "1";
}

/**
 * Guest (external) feedback is a second gate on top of performance reviews: the
 * schema is certified on a disposable database, but it stays off in production
 * until the owner enables GARCILOGA_PERF_EXTERNAL_FEEDBACK=1 and its Nara guide ships.
 */
export function externalFeedbackEnabled(): boolean {
  return performanceReviewsEnabled() && process.env.GARCILOGA_PERF_EXTERNAL_FEEDBACK === "1";
}
