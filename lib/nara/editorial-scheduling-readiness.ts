/**
 * Owner-facing status of the next internal scheduling step.
 *
 * This is a pure, read-only diagnostic. It does NOT authorize a provider send,
 * issue an operator attestation, certify external inventory or change executors.
 * The database RPC is the sole authority for scheduling internal jobs.
 */
export type SchedulingInput = Readonly<{
  enabled: boolean;
  draftsEnabled: boolean;
  planEnabled: boolean;
  activePublisher: "chatgpt" | "backend";
  backendReady: boolean;
  policyEnabled: boolean;
  paidSpendAllowed: boolean;
  linkedinAllowed: boolean;
  bufferTargetConfigured: boolean;
  handoverAttested: boolean;
  evidenceWeek: string | null;
  evidenceValidUntil: string | null;
  declaredExternalPosts: number | null;
  nextWeek: string;
  observedAt: string;
}>;

export type SchedulingReadiness = Readonly<{
  canRequestInternalScheduling: boolean;
  blockerCodes: readonly string[];
  externalPostsDeclared: number | null;
  remainingWeeklySlotsUpperBound: number | null;
  internalSchedulingOnly: true;
  providerPublishAllowed: false;
}>;

export function assessEditorialScheduling(input: SchedulingInput): SchedulingReadiness {
  const blockers: string[] = [];
  const push = (code: string) => blockers.push(code);
  if (!input.enabled) push("AUTOSCHEDULING_DISABLED");
  if (!input.planEnabled || !input.draftsEnabled) push("EDITORIAL_STAGES_DISABLED");
  if (!input.policyEnabled || input.paidSpendAllowed || !input.linkedinAllowed)
    push("STANDING_POLICY_NOT_ELIGIBLE");
  if (!input.bufferTargetConfigured) push("BUFFER_TARGET_UNVERIFIED");
  if (input.activePublisher !== "backend" || !input.backendReady)
    push("PUBLISHER_HANDOVER_NOT_COMPLETE");
  const t = Date.parse(input.observedAt);
  const expiry = input.evidenceValidUntil === null ? NaN
    : Date.parse(input.evidenceValidUntil);
  if (!input.handoverAttested || !Number.isFinite(t) ||
      !Number.isFinite(expiry) || expiry <= t ||
      input.evidenceWeek !== input.nextWeek)
    push("HANDOVER_EVIDENCE_MISSING_OR_EXPIRED");

  const external = input.declaredExternalPosts;
  if (external === null || !Number.isInteger(external) ||
      external < 0 || external > 100)
    push("EXTERNAL_WEEKLY_INVENTORY_UNKNOWN");
  else if (external >= 3) push("ORGANIC_WEEKLY_CAP_REACHED");

  // Internal jobs have not been counted in this read-only snapshot.
  // This is explicitly an UPPER bound, not a reservation or permission.
  return {
    canRequestInternalScheduling: blockers.length === 0,
    blockerCodes: blockers,
    externalPostsDeclared: external,
    remainingWeeklySlotsUpperBound:
      external === null || !Number.isInteger(external) || external < 0
        ? null : Math.max(0, 3 - external),
    internalSchedulingOnly: true,
    providerPublishAllowed: false
  };
}
