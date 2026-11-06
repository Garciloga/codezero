import type { PublicationJob } from "./publishing-queue.ts";
import { approve, requestApproval, revise, schedule } from "./publishing-queue.ts";

export type VerifiedActor = Readonly<{
  userId: string;
  workspaceId: string;
  role: "owner" | "admin" | "editor" | "viewer";
  authenticated: true;
}>;
export type QueueAction = "submit" | "approve" | "reject" | "schedule" | "revise";

export interface QueueRepository {
  /** Must lock/CAS on (id, revision, status) and append an audit record in the SAME transaction. */
  mutate(args: {
    workspaceId: string;
    jobId: string;
    expectedRevision: number;
    expectedStatus: PublicationJob["status"];
    actorId: string;
    event: string;
    replacement: PublicationJob;
  }): Promise<PublicationJob>;
  get(workspaceId: string, jobId: string): Promise<PublicationJob | null>;
}

export function assertAuthority(actor: VerifiedActor | null, workspaceId: string, action: QueueAction): asserts actor is VerifiedActor {
  if (!actor?.authenticated || !actor.userId || actor.workspaceId !== workspaceId)
    throw new Error("unauthorized");
  // Only a human owner may grant final approval. An AI/service credential never qualifies.
  if (action === "approve" && actor.role !== "owner") throw new Error("owner_approval_required");
  if (action !== "approve" && !["owner", "admin", "editor"].includes(actor.role))
    throw new Error("insufficient_role");
}

export async function transitionPublication(
  repository: QueueRepository,
  actor: VerifiedActor | null,
  workspaceId: string,
  jobId: string,
  action: QueueAction,
  at: string,
  edit?: { contentHash: string; dueAt: string }
): Promise<PublicationJob> {
  assertAuthority(actor, workspaceId, action);
  if (!Number.isFinite(Date.parse(at))) throw new Error("invalid_clock");
  const current = await repository.get(workspaceId, jobId);
  if (!current || current.workspaceId !== workspaceId) throw new Error("not_found");
  let replacement: PublicationJob;
  switch (action) {
    case "submit": replacement = requestApproval(current); break;
    case "approve": replacement = approve(current, actor.userId, at); break;
    case "schedule": replacement = schedule(current); break;
    case "revise":
      if (!edit || !/^[a-f0-9]{64}$/.test(edit.contentHash) || !Number.isFinite(Date.parse(edit.dueAt)))
        throw new Error("invalid_revision");
      replacement = revise(current, edit.contentHash, edit.dueAt);
      break;
    case "reject":
      if (current.status !== "pending_approval") throw new Error("invalid_state");
      replacement = { ...current, status: "draft", approvedBy: undefined,
        approvedRevision: undefined, approvedAt: undefined };
      break;
    default: throw new Error("invalid_action");
  }
  return repository.mutate({
    workspaceId, jobId, actorId: actor.userId, expectedRevision: current.revision,
    expectedStatus: current.status, event: action, replacement
  });
}
