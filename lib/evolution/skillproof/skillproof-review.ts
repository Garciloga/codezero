// Ported from PR #293 (feat/garciloga-evolution-master @ 173dc4fd, lib/future-modules/skillproof-review.ts). Logic unchanged.
import { prepareSkillProof, type SkillProofRequest, type VerifiedEvidenceFact } from './skillproof.ts';
import { validId, validTimestamp } from './shared.ts';

/** Domain-only workflow. The server must authenticate and authorize the caller,
 * load current evidence with RLS, and persist using an atomic revision compare.
 * No value from a browser is evidence of authorization. */
export type ProofReviewStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type ProofReviewIssue =
  | 'INVALID_INPUT' | 'INVALID_TIME' | 'INVALID_ACTOR' | 'FORBIDDEN'
  | 'TENANT_MISMATCH' | 'STALE_REVISION' | 'STALE_EVIDENCE'
  | 'DUPLICATE_ACTION' | 'INVALID_TRANSITION' | 'INVALID_EVIDENCE';
export type ProofReviewResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: ProofReviewIssue };
const pass = <T>(value: T): ProofReviewResult<T> => ({ ok: true, value });
const deny = <T = never>(reason: ProofReviewIssue): ProofReviewResult<T> => ({ ok: false, reason });

export interface ReviewEvidencePin {
  readonly evidenceId: string;
  readonly revision: number;
}
export interface ProofReviewEvent {
  readonly actionId: string;
  readonly kind: 'approve' | 'reject' | 'revoke';
  readonly reviewerUserId: string;
  readonly decidedAt: string;
  readonly expectedRevision: number;
  readonly reasonCode: string;
  readonly from: ProofReviewStatus;
  readonly to: ProofReviewStatus;
}
export interface ProofReviewRecord {
  readonly proofId: string;
  readonly organizationId: string;
  readonly subjectUserId: string;
  readonly competencyId: string;
  readonly requestedByUserId: string;
  readonly requestedAt: string;
  readonly sources: readonly ReviewEvidencePin[];
  readonly revision: number;
  readonly status: ProofReviewStatus;
  readonly events: readonly ProofReviewEvent[];
  /** The workflow never creates a credential or assigns a competency level. */
  readonly isCredential: false;
}
export interface ProofReviewCommand {
  readonly actionId: string;
  readonly kind: 'approve' | 'reject' | 'revoke';
  readonly reviewerUserId: string;
  readonly decidedAt: string;
  readonly expectedRevision: number;
  readonly reasonCode: string;
}
export interface AuthorizedReviewActor {
  readonly organizationId: string;
  readonly userId: string;
  /** Both flags MUST be set by a fresh server-side authorization check. */
  readonly mayReview: boolean;
  readonly mayRevoke: boolean;
}

/** Pins the actual evidence revisions used to open a human review. */
export function openSkillProofReview(
  proofId: string, requestedByUserId: string, input: SkillProofRequest,
): ProofReviewResult<ProofReviewRecord> {
  if (!validId(proofId) || !validId(requestedByUserId)) return deny('INVALID_INPUT');
  const candidate = prepareSkillProof(input);
  if (!candidate.ok) return deny('INVALID_EVIDENCE');
  return pass({
    proofId, organizationId: candidate.value.organizationId,
    subjectUserId: candidate.value.subjectUserId,
    competencyId: candidate.value.competencyId,
    requestedByUserId, requestedAt: candidate.value.checkedAt,
    sources: input.evidence.map(e => ({ evidenceId: e.evidenceId, revision: e.revision }))
      .sort((a, b) => a.evidenceId.localeCompare(b.evidenceId, 'en')),
    revision: 1, status: 'pending', events: [], isCredential: false,
  });
}

/** Performs a pure proposed state transition, NOT a database transaction.
 * For approve, currentEvidence MUST come from a fresh tenant-scoped server read.
 * Caller persists new state and audit event atomically via compare-and-swap.
 */
export function transitionSkillProofReview(
  current: ProofReviewRecord,
  command: ProofReviewCommand,
  actor: AuthorizedReviewActor,
  currentEvidence?: readonly VerifiedEvidenceFact[],
): ProofReviewResult<ProofReviewRecord> {
  if (!current || !validId(current.proofId) || !validId(current.organizationId) ||
      !validId(current.subjectUserId) || !validId(current.requestedByUserId) ||
      !validId(current.competencyId) || !validTimestamp(current.requestedAt) ||
      !Number.isSafeInteger(current.revision) || current.revision < 1 ||
      !Array.isArray(current.sources) || current.sources.length < 2 ||
      !Array.isArray(current.events) || current.events.length > 2 ||
      !['pending', 'approved', 'rejected', 'revoked'].includes(current.status) ||
      current.isCredential !== false) return deny('INVALID_INPUT');
  if (!command || !validId(command.actionId) || !validId(command.reviewerUserId) ||
      !validId(command.reasonCode) || !Number.isSafeInteger(command.expectedRevision) ||
      command.expectedRevision < 1 || !['approve','reject','revoke'].includes(command.kind)) {
    return deny('INVALID_INPUT');
  }
  if (!validTimestamp(command.decidedAt)) return deny('INVALID_TIME');
  if (!actor || !validId(actor.userId) || !validId(actor.organizationId) ||
      actor.userId !== command.reviewerUserId) return deny('INVALID_ACTOR');
  if (actor.organizationId !== current.organizationId) return deny('TENANT_MISMATCH');
  if (actor.userId === current.subjectUserId || actor.userId === current.requestedByUserId ||
      actor.mayReview !== true || (command.kind === 'revoke' && actor.mayRevoke !== true)) return deny('FORBIDDEN');

  const previous = current.events.find(e => e.actionId === command.actionId);
  if (previous) {
    return previous.kind === command.kind && previous.reviewerUserId === command.reviewerUserId &&
      previous.expectedRevision === command.expectedRevision &&
      previous.reasonCode === command.reasonCode ? pass(current) : deny('DUPLICATE_ACTION');
  }
  if (command.expectedRevision !== current.revision) return deny('STALE_REVISION');
  if (command.decidedAt < current.requestedAt ||
      (current.events.length > 0 && command.decidedAt < current.events[current.events.length - 1].decidedAt)) {
    return deny('INVALID_TIME');
  }
  const to: ProofReviewStatus = command.kind === 'approve' ? 'approved' :
    command.kind === 'reject' ? 'rejected' : 'revoked';
  if ((current.status !== 'pending' || !['approve','reject'].includes(command.kind)) &&
      (current.status !== 'approved' || command.kind !== 'revoke')) return deny('INVALID_TRANSITION');
  if (command.kind === 'approve') {
    if (!Array.isArray(currentEvidence)) return deny('INVALID_EVIDENCE');
    const verified = prepareSkillProof({
      organizationId: current.organizationId, subjectUserId: current.subjectUserId,
      competencyId: current.competencyId, reviewedAt: command.decidedAt, evidence: currentEvidence,
    });
    if (!verified.ok) return deny('INVALID_EVIDENCE');
    const pinned = new Map(current.sources.map(e => [e.evidenceId, e.revision]));
    if (pinned.size !== current.sources.length || currentEvidence.length !== pinned.size ||
        currentEvidence.some(e => pinned.get(e.evidenceId) !== e.revision)) return deny('STALE_EVIDENCE');
    // Independent reviewers cannot approve evidence they personally verified.
    if (currentEvidence.some(e => e.verifiedByUserId === actor.userId)) return deny('FORBIDDEN');
  }
  const event: ProofReviewEvent = {
    actionId: command.actionId, kind: command.kind, reviewerUserId: actor.userId,
    decidedAt: command.decidedAt, expectedRevision: command.expectedRevision,
    reasonCode: command.reasonCode, from: current.status, to,
  };
  return pass({ ...current, status: to, revision: current.revision + 1,
    events: [...current.events, event] });
}
