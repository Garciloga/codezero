import { COMPETENCIES, type JobProfile, type CompetencyKey } from '../competency-matrix.ts';
import type { canonicalCompetencyView } from '../detroid/competency-view.ts';
import { proposeCareerGaps, type CareerGPSDraft, type VerifiedSkillObservation } from './career-gps.ts';
import { blocked, validCompetencyLevel, validId, validTimestamp, type DomainResult } from './shared.ts';

/** Adapter for a live, already-authorized canonical competency snapshot.
 * The caller MUST establish session membership, subject ownership, and tenant
 * scope server-side before fetching the view. The view has no subjectUserId;
 * NEVER let the client choose that binding or trust this pure function as RLS.
 */
export function proposeCareerGPSFromCanonical(input: {
  readonly organizationId: string;
  readonly subjectUserId: string;
  readonly profile: JobProfile;
  readonly view: ReturnType<typeof canonicalCompetencyView>;
}): DomainResult<CareerGPSDraft> {
  if (!input || !validId(input.organizationId) || !validId(input.subjectUserId) ||
      !input.profile || !validId(input.profile.position_key) ||
      !input.view || !validTimestamp(input.view.readAt) ||
      !Array.isArray(input.view.competencies)) return blocked('INVALID_INPUT');
  // Personal evidence has no tenant ID; never allow an enterprise view to
  // masquerade as personal, or allow an individual view inside an organization.
  const personal = input.organizationId === 'personal';
  if (personal
      ? input.view.context?.kind !== 'individual' || input.view.context.id !== null
      : input.view.context?.kind !== 'organization' || input.view.context.id !== input.organizationId
  ) return blocked('TENANT_MISMATCH');
  const keys = Object.keys(COMPETENCIES) as CompetencyKey[];
  const viewByKey = new Map(input.view.competencies.map(row => [row?.key, row]));
  if (viewByKey.size !== keys.length || input.view.competencies.length !== keys.length ||
      keys.some(key => !viewByKey.has(key))) return blocked('INVALID_INPUT');
  const targets = [] as {
    competencyId: string; targetLevel: number; weight: 1 | 2 | 3; learningUnitIds: string[];
  }[];
  const observations: VerifiedSkillObservation[] = [];
  for (const key of keys) {
    const level = input.profile.expected[key];
    const weight = input.profile.weights[key];
    if (!validCompetencyLevel(level) || !['low','medium','high'].includes(weight)) {
      return blocked('INVALID_LEVEL');
    }
    targets.push({ competencyId:key,targetLevel:level,
      weight:weight === 'high' ? 3 : weight === 'medium' ? 2 : 1,
      // Do not invent course mappings without an authorized content catalog.
      learningUnitIds:[] });
    const row = viewByKey.get(key)!;
    if (!Number.isSafeInteger(row.independentCaseCount) || row.independentCaseCount < 0 ||
        !Number.isSafeInteger(row.evidenceCount) || row.evidenceCount < 0 ||
        (row.validatedLevel !== null && !validCompetencyLevel(row.validatedLevel))) {
      return blocked('INVALID_LEVEL');
    }
    if (row.lastReviewedAt !== null &&
        (!validTimestamp(row.lastReviewedAt) || row.lastReviewedAt > input.view.readAt)) return blocked('INVALID_TIME');
    if (row.validatedLevel !== null) {
      observations.push({
        organizationId:input.organizationId, subjectUserId:input.subjectUserId,
        competencyId:key, verifiedLevel:row.validatedLevel,
        verifiedEvidenceCount:row.independentCaseCount,
        // Existing canonical policy requires an independent human case for L3/L4.
        // Lower levels remain unknown until reviewer-approved evidence is linked.
        reviewerConfirmed:row.validatedLevel >= 3 && row.independentCaseCount >= 3 &&
          row.lastReviewedAt !== null && row.coverageState === 'sufficient',
      });
    }
  }
  return proposeCareerGaps({ organizationId:input.organizationId,
    subjectUserId:input.subjectUserId,targetPositionId:input.profile.position_key,
    skills:targets,observations });
}
