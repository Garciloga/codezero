/**
 * Nara Copilot publication queue core. Pure decision logic only:
 * no network calls, scheduling, provider tokens or automatic publishing.
 * Persistence, role checks and provider reconciliation belong to server adapters.
 */
export type Channel = "linkedin" | "facebook" | "instagram" | "tiktok";
export type Provider = "buffer" | "metricool";
export type QueueStatus = "draft" | "pending_approval" | "approved" | "scheduled" | "dispatching" | "reconcile" | "published" | "retry_wait" | "failed" | "cancelled";
export type PublicationProof = {
  providerPostId: string;
  provider: Provider;
  networkUrl?: string;
  providerConfirmedAt: string;
  retrievedAt: string;
};
export type PublicationJob = {
  id: string;
  workspaceId: string;
  channel: Channel;
  accountId: string;
  accountIdentity?: string; // provider-neutral social account key; required for persisted jobs.
  provider: Provider;
  contentHash: string; // SHA-256 of canonical text, media IDs, target and locale, computed server-side.
  revision: number;
  status: QueueStatus;
  dueAt: string;
  approvedRevision?: number;
  approvedBy?: string;
  approvedAt?: string;
  attempts: number;
  nextAttemptAt?: string;
  dispatchKey?: string;
  leaseUntil?: string;
  proof?: PublicationProof;
};
export function duplicateKey(j: Pick<PublicationJob, "workspaceId" | "channel" | "accountId" | "contentHash" | "accountIdentity">): string {
  return JSON.stringify([j.workspaceId, j.channel, j.accountIdentity ?? j.accountId, j.contentHash]);
}
export function hasDuplicate(candidate: PublicationJob, active: PublicationJob[]): boolean {
  return active.some(j => j.id !== candidate.id &&
    !["failed", "cancelled"].includes(j.status) &&
    duplicateKey(j) === duplicateKey(candidate));
}
export function requestApproval(job: PublicationJob): PublicationJob {
  if (!["draft", "pending_approval", "approved"].includes(job.status)) throw new Error("invalid_state");
  return { ...job, status: "pending_approval", approvedRevision: undefined, approvedBy: undefined, approvedAt: undefined };
}
export function approve(job: PublicationJob, actorId: string, at: string): PublicationJob {
  if (job.status !== "pending_approval" || !actorId) throw new Error("approval_required");
  return { ...job, status: "approved", approvedBy: actorId, approvedRevision: job.revision, approvedAt: at };
}
export function revise(job: PublicationJob, contentHash: string, dueAt: string): PublicationJob {
  if (["dispatching", "reconcile", "published", "cancelled"].includes(job.status)) throw new Error("immutable_dispatch");
  if (!contentHash) throw new Error("content_required");
  return { ...job, revision: job.revision + 1, contentHash, dueAt, status: "pending_approval",
    approvedRevision: undefined, approvedBy: undefined, approvedAt: undefined, nextAttemptAt: undefined };
}
export function schedule(job: PublicationJob): PublicationJob {
  if (job.status !== "approved" || !job.approvedBy || job.approvedRevision !== job.revision) throw new Error("not_approved");
  return { ...job, status: "scheduled" };
}
export function canDispatch(job: PublicationJob, now: string): boolean {
  return job.status === "scheduled" &&
    job.approvedRevision === job.revision && Boolean(job.approvedBy) &&
    Date.parse(job.dueAt) <= Date.parse(now) && !job.proof;
}
/** Call under an atomic database lock, with a unique dispatchKey and durable lease. */
export function beginDispatch(job: PublicationJob, now: string, leaseUntil: string): PublicationJob {
  if (!canDispatch(job, now) || Date.parse(leaseUntil) <= Date.parse(now)) throw new Error("cannot_dispatch");
  return { ...job, status: "dispatching", attempts: job.attempts + 1,
    dispatchKey: job.dispatchKey ?? job.id + ":" + job.revision, leaseUntil };
}
/** Unknown provider response must be reconciled, NEVER blindly retried. */
export function uncertainDispatch(job: PublicationJob): PublicationJob {
  if (job.status !== "dispatching") throw new Error("invalid_state");
  return { ...job, status: "reconcile" };
}
export function confirmedPublished(job: PublicationJob, proof: PublicationProof): PublicationJob {
  if (!["dispatching", "reconcile"].includes(job.status) || !proof.providerPostId || proof.provider !== job.provider)
    throw new Error("invalid_proof");
  return { ...job, status: "published", proof, leaseUntil: undefined };
}
/** Retry only after provider confirms no publication or an unequivocally safe pre-send failure. */
export function confirmedNotPublished(job: PublicationJob, now: string, maxAttempts = 3): PublicationJob {
  if (!["dispatching", "reconcile"].includes(job.status)) throw new Error("invalid_state");
  if (job.attempts >= maxAttempts) return { ...job, status: "failed", leaseUntil: undefined };
  const delayMs = Math.min(60 * 60_000, 60_000 * 2 ** Math.max(0, job.attempts - 1));
  return { ...job, status: "retry_wait", nextAttemptAt: new Date(Date.parse(now) + delayMs).toISOString(), leaseUntil: undefined };
}
export function releaseRetry(job: PublicationJob, now: string): PublicationJob {
  if (job.status !== "retry_wait" || !job.nextAttemptAt || Date.parse(now) < Date.parse(job.nextAttemptAt))
    throw new Error("retry_not_due");
  if (job.approvedRevision !== job.revision || !job.approvedBy) throw new Error("approval_expired");
  return { ...job, status: "scheduled", nextAttemptAt: undefined };
}

/** Cancel only an internal job that has never been claimed by a dispatcher. */
export function cancelBeforeDispatch(job: PublicationJob): PublicationJob {
  if (!["draft","pending_approval","approved","scheduled"].includes(job.status) ||
      job.attempts !== 0 || Boolean(job.proof) || Boolean(job.dispatchKey) ||
      Boolean(job.leaseUntil) || Boolean(job.nextAttemptAt))
    throw new Error("dispatch_or_publication_may_exist");
  return {...job,status:"cancelled",
    approvedRevision:undefined,approvedBy:undefined,approvedAt:undefined};
}
