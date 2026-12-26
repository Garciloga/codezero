/** Pure workflow logic. API callers must independently verify authentication and tenant membership. */
export type HandoffStatus = 'draft' | 'offered' | 'accepted' | 'rejected' | 'completed' | 'cancelled';
export type HandoffAction = 'offer' | 'accept' | 'reject' | 'complete' | 'cancel';
export type Handoff = {
  id: string; organizationId: string; fromUserId: string; toUserId: string;
  status: HandoffStatus; revision: number;
  requiredChecklistIds: readonly string[]; completedChecklistIds: readonly string[]; updatedAt: string;
};
export type HandoffActor = { organizationId: string; userId: string };
export type HandoffTransition = { action: HandoffAction; expectedRevision: number; at: string };
export type HandoffEvent = {
  eventType: string; organizationId: string; handoffId: string; actorId: string;
  previousStatus: HandoffStatus; status: HandoffStatus; revision: number; occurredAt: string;
};
const allowed: Readonly<Record<HandoffAction, readonly HandoffStatus[]>> = {
  offer: ['draft', 'rejected'], accept: ['offered'], reject: ['offered'],
  complete: ['accepted'], cancel: ['draft', 'offered', 'rejected'],
};
const nextStatus: Readonly<Record<HandoffAction, HandoffStatus>> = {
  offer: 'offered', accept: 'accepted', reject: 'rejected', complete: 'completed', cancel: 'cancelled',
};
function fail(code: string): never { throw new Error('HANDOFF_' + code); }
function validTime(time: string): boolean { return Number.isFinite(Date.parse(time)) && /(?:Z|[+-]\d\d:\d\d)$/.test(time); }
/** Actor must be server-authenticated and authorized; this function is not a database access boundary. */
export function transitionHandoff(handoff: Handoff, actor: HandoffActor, input: HandoffTransition): { handoff: Handoff; event: HandoffEvent } {
  if (!handoff.id || !handoff.organizationId || !handoff.fromUserId || !handoff.toUserId || handoff.fromUserId === handoff.toUserId) fail('INVALID_RECORD');
  if (!actor.userId || !actor.organizationId || actor.organizationId !== handoff.organizationId) fail('TENANT_SCOPE');
  if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision !== handoff.revision) fail('REVISION_CONFLICT');
  if (!validTime(input.at)) fail('INVALID_TIMESTAMP');
  if (!Object.prototype.hasOwnProperty.call(allowed, input.action) || !allowed[input.action].includes(handoff.status)) fail('INVALID_TRANSITION');
  const actorAllowed = input.action === 'accept' || input.action === 'reject' || input.action === 'complete'
    ? actor.userId === handoff.toUserId : actor.userId === handoff.fromUserId;
  if (!actorAllowed) fail('FORBIDDEN_ACTOR');
  if (input.action === 'complete') {
    const completed = new Set(handoff.completedChecklistIds);
    if (handoff.requiredChecklistIds.some(id => !completed.has(id))) fail('PENDING_CHECKLIST');
  }
  const previousStatus = handoff.status;
  const next: Handoff = { ...handoff, status: nextStatus[input.action], revision: handoff.revision + 1, updatedAt: input.at };
  return { handoff: next, event: {
    eventType: 'handoff.' + input.action, organizationId: handoff.organizationId, handoffId: handoff.id,
    actorId: actor.userId, previousStatus, status: next.status, revision: next.revision, occurredAt: input.at,
  } };
}
