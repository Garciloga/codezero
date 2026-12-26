// Ported from PR #293 (feat/garciloga-evolution-master @ 173dc4fd, lib/future-modules/skillproof.ts). Logic unchanged.
import { blocked, ok, validId, validTimestamp, type DomainResult } from './shared.ts';

/** A verified fact must originate from a trusted server read, not client input. */
export interface VerifiedEvidenceFact {
  readonly evidenceId: string;
  readonly organizationId: string;
  readonly subjectUserId: string;
  readonly competencyId: string;
  readonly createdAt: string;
  readonly verifiedAt: string | null;
  readonly verifiedByUserId: string | null;
  readonly status: 'pending' | 'verified' | 'rejected' | 'revoked';
  readonly revision: number;
}

export interface SkillProofRequest {
  readonly organizationId: string;
  readonly subjectUserId: string;
  readonly competencyId: string;
  readonly reviewedAt: string;
  readonly evidence: readonly VerifiedEvidenceFact[];
}

export interface SkillProofCandidate {
  readonly organizationId: string;
  readonly subjectUserId: string;
  readonly competencyId: string;
  readonly evidenceIds: readonly string[];
  readonly checkedAt: string;
  readonly requiresHumanApproval: true;
}

/**
 * Returns a candidate for independent human verification; does NOT grant a
 * credential, competency level, performance grade or employment decision.
 * Caller must first load all records through authorized tenant-scoped RLS.
 */
export function prepareSkillProof(request: SkillProofRequest): DomainResult<SkillProofCandidate> {
  if (!request || !validId(request.organizationId) || !validId(request.subjectUserId) ||
      !validId(request.competencyId)) return blocked('INVALID_INPUT');
  if (!validTimestamp(request.reviewedAt)) return blocked('INVALID_TIME');
  if (!Array.isArray(request.evidence)) return blocked('INVALID_INPUT');
  if (request.evidence.length < 2) return blocked('INSUFFICIENT_EVIDENCE');
  if (request.evidence.length > 50) return blocked('INVALID_INPUT');
  const seen = new Set<string>();
  for (const item of request.evidence) {
    if (!item || !validId(item.evidenceId) || !validId(item.verifiedByUserId) ||
        !Number.isSafeInteger(item.revision) || item.revision < 1) return blocked('INVALID_INPUT');
    if (seen.has(item.evidenceId)) return blocked('DUPLICATE_ID');
    seen.add(item.evidenceId);
    if (item.organizationId !== request.organizationId) return blocked('TENANT_MISMATCH');
    if (item.subjectUserId !== request.subjectUserId || item.competencyId !== request.competencyId) {
      return blocked('SUBJECT_MISMATCH');
    }
    if (item.status !== 'verified' || !validTimestamp(item.verifiedAt)) return blocked('UNVERIFIED_EVIDENCE');
    if (!validTimestamp(item.createdAt) ||
        item.createdAt > item.verifiedAt! || item.verifiedAt! > request.reviewedAt) return blocked('INVALID_TIME');
    if (item.verifiedByUserId === item.subjectUserId) return blocked('INVALID_REVIEWER');
  }
  return ok({ organizationId: request.organizationId, subjectUserId: request.subjectUserId,
    competencyId: request.competencyId, evidenceIds: [...seen].sort(),
    checkedAt: request.reviewedAt, requiresHumanApproval: true });
}
