// Ported from PR #293 (feat/garciloga-evolution-master @ 173dc4fd, lib/future-modules/learning-impact.ts). Logic unchanged.
import { blocked, ok, validId, type DomainResult } from './shared.ts';

export interface LearningImpactObservation {
  readonly organizationId: string;
  readonly cohortId: string;
  readonly userId: string;
  readonly baselineScore: number | null;
  readonly followupScore: number | null;
  readonly baselineVerified: boolean;
  readonly followupVerified: boolean;
}
export interface ImpactAggregate {
  readonly cohortId: string;
  readonly pairedParticipants: number;
  readonly baselineMean: number;
  readonly followupMean: number;
  readonly differencePercentagePoints: number;
  readonly measurement: 'VERIFIED_PAIRED_LEARNING_SCORES';
  readonly isFinancialROI: false;
}
const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * No per-person identifiers in results. Reject mixed tenants/duplicate rows and
 * suppress groups below k=5, including incomplete/nonverified pairs.
 * This is a learning score delta, NOT proven causality, savings or financial ROI.
 */
export function aggregateLearningImpact(input: {
  readonly organizationId: string;
  readonly cohortId: string;
  readonly observations: readonly LearningImpactObservation[];
}): DomainResult<ImpactAggregate> {
  if (!input || !validId(input.organizationId) || !validId(input.cohortId) ||
      !Array.isArray(input.observations) || input.observations.length > 10000) return blocked('INVALID_INPUT');
  const ids = new Set<string>();
  let paired = 0, baselineSum = 0, followupSum = 0;
  for (const item of input.observations) {
    if (!item || !validId(item.userId)) return blocked('INVALID_INPUT');
    if (item.organizationId !== input.organizationId) return blocked('TENANT_MISMATCH');
    if (item.cohortId !== input.cohortId) return blocked('INVALID_COHORT');
    if (ids.has(item.userId)) return blocked('DUPLICATE_ID');
    ids.add(item.userId);
    for (const score of [item.baselineScore, item.followupScore]) {
      if (score !== null && (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100)) {
        return blocked('INVALID_INPUT');
      }
    }
    if (typeof item.baselineVerified !== 'boolean' || typeof item.followupVerified !== 'boolean') {
      return blocked('INVALID_INPUT');
    }
    if (item.baselineScore === null || item.followupScore === null ||
        !item.baselineVerified || !item.followupVerified) continue;
    paired += 1;
    baselineSum += item.baselineScore;
    followupSum += item.followupScore;
  }
  if (paired < 5) return blocked('SUPPRESSED_SMALL_GROUP');
  const baseline = baselineSum / paired;
  const followup = followupSum / paired;
  return ok({ cohortId: input.cohortId, pairedParticipants: paired,
    baselineMean: round2(baseline), followupMean: round2(followup),
    differencePercentagePoints: round2(followup - baseline),
    measurement: 'VERIFIED_PAIRED_LEARNING_SCORES', isFinancialROI: false });
}
