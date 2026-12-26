/**
 * Read-only external reconciliation decision aid.
 * Does not publish, schedule, delete, retry, or confirm posts.
 * Remote status is advisory until the provider provides an actual receipt.
 */
export type ExternalProvider = "buffer" | "metricool";
export type ExternalStatus = "scheduled" | "sending" | "published" | "unknown" | "cancelled";
export type ExternalObservation = {
  provider: ExternalProvider;
  channel: "linkedin" | "facebook" | "instagram" | "tiktok";
  accountIdentity: string;
  externalId: string;
  text: string;
  status: ExternalStatus;
  observedAt: string;
};
export type Coverage = {
  provider: ExternalProvider;
  channel: ExternalObservation["channel"];
  accountIdentity: string;
  observedAt: string;
  complete: boolean; // only true after pagination and all provider statuses checked
};
export type Candidate = {
  channel: ExternalObservation["channel"];
  accountIdentity: string;
  text: string;
};
export type ReconciliationDecision =
  | { status: "missing_coverage"; missingProviders: ExternalProvider[] }
  | { status: "possible_duplicate"; matches: Array<Pick<ExternalObservation,"provider"|"externalId"|"status">> }
  | { status: "manual_review_required"; matches: [] };

export function comparableText(input: string): string {
  return input.normalize("NFC").replace(/\r\n?/g,"\n").trim().replace(/\s+/gu," ").toLocaleLowerCase("es");
}

/**
 * Fail closed when a connected provider hasn't supplied a fresh, COMPLETE snapshot.
 * A no-match result is NEVER authorization for automatic dispatch.
 */
export function reconcileExternalPosts(
  candidate: Candidate,
  observations: readonly ExternalObservation[],
  coverage: readonly Coverage[],
  expectedProviders: readonly ExternalProvider[],
  at: string,
  maxAgeMs = 15 * 60_000
): ReconciliationDecision {
  const now = Date.parse(at);
  if (!Number.isFinite(now) || expectedProviders.length === 0 || !candidate.accountIdentity ||
      !candidate.text.trim() || maxAgeMs <= 0) throw Error("INVALID_RECONCILIATION_CONTEXT");
  const missing = [...new Set(expectedProviders)].filter((provider) => !coverage.some((c) =>
    c.provider === provider && c.channel === candidate.channel &&
    c.accountIdentity === candidate.accountIdentity && c.complete &&
    Number.isFinite(Date.parse(c.observedAt)) &&
    Date.parse(c.observedAt) <= now && now - Date.parse(c.observedAt) <= maxAgeMs
  ));
  if (missing.length) return {status:"missing_coverage",missingProviders:missing};

  const needle = comparableText(candidate.text);
  const matches = observations.filter((p) =>
    expectedProviders.includes(p.provider) && p.channel === candidate.channel &&
    p.accountIdentity === candidate.accountIdentity &&
    p.status !== "cancelled" && comparableText(p.text) === needle
  ).map(({provider,externalId,status})=>({provider,externalId,status}));
  if(matches.length)return {status:"possible_duplicate",matches};
  return {status:"manual_review_required",matches:[]};
}
