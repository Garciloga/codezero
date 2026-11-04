/** Release gate: schema and tenant permissions must be verified before exposing the module. */
export function performanceReviewsEnabled(): boolean {
  return process.env.GARCILOGA_PERFORMANCE_REVIEWS === "1";
}
