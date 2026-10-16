import { HrError, requireHrAccess, type HrActor } from "./domain.ts";

export type HrInvitationIntent = Readonly<{
  organizationId: string; employeeId: string; email: string; requestId: string;
}>;
export type HrInvitationReceipt = Readonly<{
  requestId: string; status: "queued" | "rejected"; reason?: string;
}>;
/**
 * Identity-owned boundary. An identity implementation must verify org membership
 * and seat availability independently; HR has no mail, Auth or delivery capability.
 * requestId is the stable idempotency key for retrying an outbox event.
 */
export interface IdentityInvitationGateway {
  enqueueRequests(intents: readonly HrInvitationIntent[]): Promise<readonly HrInvitationReceipt[]>;
}
export async function queueHrInvitationRequests(
  actor: HrActor,
  organizationId: string,
  requests: readonly Omit<HrInvitationIntent, "organizationId">[],
  identity: IdentityInvitationGateway,
): Promise<readonly HrInvitationReceipt[]> {
  requireHrAccess(actor, organizationId, "hr:invite");
  if (!Array.isArray(requests) || requests.length < 1 || requests.length > 2000)
    throw new HrError("HR_INVITATION_BATCH_INVALID");
  const seen = new Set<string>();
  for (const req of requests) {
    if (!req || !req.employeeId || !req.requestId || seen.has(req.requestId) ||
        typeof req.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.email)) {
      throw new HrError("HR_INVITATION_BATCH_INVALID");
    }
    seen.add(req.requestId);
  }
  const receipts = await identity.enqueueRequests(requests.map(req => ({ ...req, organizationId })));
  if (!Array.isArray(receipts) || receipts.length !== requests.length ||
      receipts.some(receipt => !receipt || !seen.has(receipt.requestId) ||
        !["queued", "rejected"].includes(receipt.status)) ||
      new Set(receipts.map(receipt => receipt.requestId)).size !== receipts.length) {
    throw new HrError("HR_IDENTITY_CONTRACT_FAILED");
  }
  return receipts.map(receipt => ({ ...receipt }));
}
