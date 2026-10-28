import { blocked, ok, validCompetencyLevel, validId, type DomainResult } from './shared';

export interface TargetSkill {
  readonly competencyId: string;
  readonly targetLevel: number;
  readonly weight: 1 | 2 | 3;
  readonly learningUnitIds: readonly string[];
}
export interface VerifiedSkillObservation {
  readonly organizationId: string;
  readonly subjectUserId: string;
  readonly competencyId: string;
  readonly verifiedLevel: number;
  readonly verifiedEvidenceCount: number;
  readonly reviewerConfirmed: boolean;
}
export interface CareerGPSRequest {
  readonly organizationId: string;
  readonly subjectUserId: string;
  readonly targetPositionId: string;
  readonly skills: readonly TargetSkill[];
  readonly observations: readonly VerifiedSkillObservation[];
}
export interface CareerGap {
  readonly competencyId: string;
  readonly targetLevel: number;
  readonly currentVerifiedLevel: number | null;
  readonly gap: number | null;
  readonly weight: 1 | 2 | 3;
  readonly learningUnitIds: readonly string[];
  readonly explanation: 'UNKNOWN_EVIDENCE' | 'BELOW_TARGET' | 'TARGET_MET';
}
export interface CareerGPSDraft {
  readonly targetPositionId: string;
  readonly gaps: readonly CareerGap[];
  readonly manualDecisionRequired: true;
  readonly isHiringRecommendation: false;
}

/** Explainable learning suggestions only. Never certify skills or rank employees. */
export function proposeCareerGaps(request: CareerGPSRequest): DomainResult<CareerGPSDraft> {
  if (!request || !validId(request.organizationId) || !validId(request.subjectUserId) ||
      !validId(request.targetPositionId) || !Array.isArray(request.skills) ||
      !Array.isArray(request.observations) || request.skills.length < 1 || request.skills.length > 40 ||
      request.observations.length > 40) return blocked('INVALID_INPUT');
  const targetSeen = new Set<string>();
  const targets = [] as TargetSkill[];
  for (const skill of request.skills) {
    if (!skill || !validId(skill.competencyId) || !validCompetencyLevel(skill.targetLevel) ||
        ![1, 2, 3].includes(skill.weight) || !Array.isArray(skill.learningUnitIds) ||
        skill.learningUnitIds.length > 30 || !skill.learningUnitIds.every(validId)) return blocked('INVALID_LEVEL');
    if (targetSeen.has(skill.competencyId)) return blocked('DUPLICATE_ID');
    targetSeen.add(skill.competencyId);
    targets.push(skill);
  }
  const observations = new Map<string, VerifiedSkillObservation>();
  for (const observed of request.observations) {
    if (!observed || !validId(observed.competencyId) ||
        !validCompetencyLevel(observed.verifiedLevel) ||
        !Number.isSafeInteger(observed.verifiedEvidenceCount) || observed.verifiedEvidenceCount < 0 ||
        typeof observed.reviewerConfirmed !== 'boolean') return blocked('INVALID_LEVEL');
    if (observed.organizationId !== request.organizationId) return blocked('TENANT_MISMATCH');
    if (observed.subjectUserId !== request.subjectUserId) return blocked('SUBJECT_MISMATCH');
    if (observations.has(observed.competencyId)) return blocked('DUPLICATE_ID');
    observations.set(observed.competencyId, observed);
  }
  const gaps = targets.map(skill => {
    const o = observations.get(skill.competencyId);
    // Never turn missing, unreviewed or <3 evidence points into a level zero.
    const level = o && o.reviewerConfirmed && o.verifiedEvidenceCount >= 3
      ? o.verifiedLevel : null;
    const gap = level === null ? null : Math.max(0, skill.targetLevel - level);
    const explanation = level === null ? 'UNKNOWN_EVIDENCE' : gap! > 0 ? 'BELOW_TARGET' : 'TARGET_MET';
    return { competencyId: skill.competencyId, targetLevel: skill.targetLevel,
      currentVerifiedLevel: level, gap, weight: skill.weight, learningUnitIds: skill.learningUnitIds,
      explanation } as CareerGap;
  });
  // Unknown evidence first, then largest weighted learning gap. Deterministic ID tie-break.
  gaps.sort((a, b) => (a.gap === null ? 0 : 1) - (b.gap === null ? 0 : 1) ||
    ((b.gap ?? 0) * b.weight) - ((a.gap ?? 0) * a.weight) ||
    a.competencyId.localeCompare(b.competencyId, 'en'));
  return ok({ targetPositionId: request.targetPositionId, gaps,
    manualDecisionRequired: true, isHiringRecommendation: false });
}
