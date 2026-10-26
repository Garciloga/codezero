import { COMPETENCIES, COMPETENCY_DEFINITIONS_VERSION, competencyProfile, type CompetencyEvidence, type CompetencyKey, type JobProfile } from '../competency-matrix.ts';

export type EvidenceScope = { userId: string; organizationId: string | null };
/** v2 (additive over v1): definitionsVersion, reviewState and evidenceDiversity per row. */
export const COMPETENCY_CONTRACT_VERSION = 2 as const;
export type CompetencyReviewState = 'no_data' | 'unreviewed' | 'pending_review' | 'reviewed';
const human = (e: CompetencyEvidence) => e.review_source === 'manager' || e.review_source === 'admin';
const scored = (e: CompetencyEvidence, key: CompetencyKey) => Number.isInteger(e.competency_scores[key])
  && Number(e.competency_scores[key]) >= 0 && Number(e.competency_scores[key]) <= 4;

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

export function canonicalCompetencyView(
  evidence: CompetencyEvidence[], scope: EvidenceScope,
  profile: JobProfile | null, now = new Date(),
) {
  const eligible = scopedCompetencyEvidence(evidence, scope, now);
  const legacy = competencyProfile(eligible, profile, now);
  return {
    contractVersion: COMPETENCY_CONTRACT_VERSION,
    context: scope.organizationId === null
      ? { kind: 'individual' as const, id: null }
      : { kind: 'organization' as const, id: scope.organizationId },
    profileVersion: profile?.version ?? null,
    definitionsVersion: COMPETENCY_DEFINITIONS_VERSION,
    readAt: now.toISOString(),
    competencies: legacy.competencies.map(c => {
      const pending = eligible.some(e => e.review_source === 'self' && scored(e, c.key));
      const reviewed = c.evidence.filter(human);
      const observed = eligible.filter(e => scored(e, c.key));
      // Human review of a source supersedes its self/auto record (same independent key).
      const reviewedKeys = new Set(observed.filter(human).map(e => e.independent_key));
      const awaiting = observed.filter(e => e.review_source === 'self' && !reviewedKeys.has(e.independent_key));
      const reviewState: CompetencyReviewState = !observed.length ? 'no_data' : reviewed.length ? 'reviewed'
        : awaiting.length ? 'pending_review' : 'unreviewed';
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
        reviewState,
        // Quantity and diversity of the evidence that the canonical rule retained.
        evidenceDiversity: {
          activities: new Set(c.evidence.map(e => e.activity_key)).size,
          kinds: [...new Set(c.evidence.map(e => e.kind))].sort(),
          humanReviewed: reviewed.length,
          independentAssistance: c.evidence.filter(e => e.assistance === 'independent').length,
          awaitingReview: new Set(awaiting.map(e => e.independent_key)).size,
          withCriticalErrors: c.criticalErrors.length,
        },
      };
    }),
  };
}

type CanonicalView = ReturnType<typeof canonicalCompetencyView>;
export type ViewComparison =
  | { status: 'not_comparable'; reason: 'different_context' | 'different_profile_version' | 'different_definitions' | 'not_chronological'; rows: [] }
  | { status: 'comparable'; from: string; to: string; rows: {
      key: CompetencyKey; before: number | null; after: number | null;
      change: 'no_data' | 'first_validation' | 'increased' | 'unchanged' | 'decreased' | 'no_longer_validated';
      newSources: string[];
    }[] };

/** G3 · Compare two canonical reads by date. Only the same context, profile version
 * and definitions are comparable; a missing level is never treated as zero. A
 * decrease can come from a corrected review or critical error: callers show it as
 * a change of evidence, not as a performance judgement. The view carries no subject:
 * both reads MUST come from the same authorized subject (see competencyViewsAsOf). */
export function compareCompetencyViews(before: CanonicalView, after: CanonicalView): ViewComparison {
  if (before.context.kind !== after.context.kind || before.context.id !== after.context.id) return { status: 'not_comparable', reason: 'different_context', rows: [] };
  if (before.profileVersion !== after.profileVersion) return { status: 'not_comparable', reason: 'different_profile_version', rows: [] };
  if (before.definitionsVersion !== after.definitionsVersion) return { status: 'not_comparable', reason: 'different_definitions', rows: [] };
  if (Date.parse(before.readAt) >= Date.parse(after.readAt)) return { status: 'not_comparable', reason: 'not_chronological', rows: [] };
  return { status: 'comparable', from: before.readAt, to: after.readAt, rows: after.competencies.map(row => {
    const old = before.competencies.find(c => c.key === row.key)!;
    const a = old.validatedLevel, b = row.validatedLevel;
    const change = a === null && b === null ? 'no_data' as const : a === null ? 'first_validation' as const
      : b === null ? 'no_longer_validated' as const : b > a ? 'increased' as const : b < a ? 'decreased' as const : 'unchanged' as const;
    const known = new Set(old.sourceRefs);
    return { key: row.key, before: a, after: b, change, newSources: row.sourceRefs.filter(ref => !known.has(ref)) };
  }) };
}

/** Same authorized snapshot read at several dates (history/evolution). */
export function competencyViewsAsOf(evidence: CompetencyEvidence[], scope: EvidenceScope, profile: JobProfile | null, dates: Date[]) {
  return [...dates].sort((a, b) => a.getTime() - b.getTime()).map(at => canonicalCompetencyView(evidence, scope, profile, at));
}
