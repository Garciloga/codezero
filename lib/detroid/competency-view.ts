import { COMPETENCIES, competencyProfile, type CompetencyEvidence, type JobProfile } from '../competency-matrix.ts';

export type EvidenceScope = { userId: string; organizationId: string | null };
export const COMPETENCY_CONTRACT_VERSION = 1 as const;

/** Pure projection of an already authorized snapshot. The caller must resolve
 * identity, live membership and permission on every request; this is not RLS.
 * Keep original evidence and the existing rubric calculation unchanged.
 */
export function scopedCompetencyEvidence(evidence: CompetencyEvidence[], scope: EvidenceScope, now = new Date()) {
  if (!scope.userId.trim() || (scope.organizationId !== null && !scope.organizationId.trim())) throw Error('INVALID_EVIDENCE_SCOPE');
  if (!Number.isFinite(now.getTime())) throw Error('INVALID_READ_TIME');
  const scoped = evidence.filter(e => e.user_id === scope.userId && e.organization_id === scope.organizationId);
  // An ID denotes one immutable source record. A duplicate with a different
  // payload is a corrupt snapshot, never an extra independent observation.
  const byId = new Map<string, CompetencyEvidence>();
  for (const e of scoped) {
    const previous = byId.get(e.id);
    if (previous && JSON.stringify(previous) !== JSON.stringify(e)) throw Error('CONFLICTING_EVIDENCE_ID');
    byId.set(e.id, e);
  }
  return [...byId.values()].filter(e => Number.isFinite(Date.parse(e.observed_at)) && Date.parse(e.observed_at) <= now.getTime());
}

/** Compute one authorized snapshot for callers needing both legacy and canonical contracts. */
export function canonicalCompetencySnapshot(
  evidence: CompetencyEvidence[], scope: EvidenceScope,
  profile: JobProfile | null, now = new Date(),
) {
  const eligible = scopedCompetencyEvidence(evidence, scope, now);
  const summary = competencyProfile(eligible, profile, now);
  return {evidence: eligible, summary, competencyView: projectCanonicalView(eligible, scope, profile, now, summary)};
}

export function canonicalCompetencyView(
  evidence: CompetencyEvidence[], scope: EvidenceScope,
  profile: JobProfile | null, now = new Date(),
) {
  return canonicalCompetencySnapshot(evidence, scope, profile, now).competencyView;
}

function projectCanonicalView(
  eligible: CompetencyEvidence[], scope: EvidenceScope, profile: JobProfile | null,
  now: Date, legacy: ReturnType<typeof competencyProfile>,
) {
  return {
    contractVersion: COMPETENCY_CONTRACT_VERSION,
    context: scope.organizationId === null
      ? { kind: 'individual' as const, id: null }
      : { kind: 'organization' as const, id: scope.organizationId },
    profileVersion: profile?.version ?? null,
    readAt: now.toISOString(),
    competencies: legacy.competencies.map(c => {
      const pending = eligible.some(e => e.review_source === 'self' && Number.isInteger(e.competency_scores[c.key])
        && Number(e.competency_scores[c.key]) >= 0 && Number(e.competency_scores[c.key]) <= 4);
      const reviewed = c.evidence.filter(e => e.review_source === 'manager' || e.review_source === 'admin');
      return {
        key: c.key, name: COMPETENCIES[c.key],
        // Legacy zero means insufficient evidence, not demonstrated failure.
        validatedLevel: c.level === 0 ? null : c.level,
        provisionalLevel: c.provisional === 0 ? null : c.provisional,
        evidenceCount: c.evidence.length,
        independentCaseCount: c.count,
        coverageState: c.level > 0 ? 'sufficient' as const : pending ? 'pending_review' as const : 'insufficient' as const,
        requiredLevel: c.expected,
        sourceRefs: c.evidence.map(e => e.id),
        lastReviewedAt: reviewed.length ? new Date(Math.max(...reviewed.map(e => Date.parse(e.observed_at)))).toISOString() : null,
      };
    }),
  };
}
