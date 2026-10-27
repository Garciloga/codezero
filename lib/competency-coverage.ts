import {COMPETENCIES,type CompetencyKey} from './competency-matrix.ts';
import type {canonicalCompetencyView} from './detroid/competency-view.ts';

/** G13 · Training-coverage model of a team/position ("competency twin"). It is NOT a
 * productivity prediction, a replica of a person or an input for staffing, pay or
 * promotion. Output is aggregate only: no per-person rows, no ranking. Members MUST
 * already be the leader's RLS-authorized population; filters never grant access. */
export const COVERAGE_MODEL_VERSION = 'competency-coverage-v1' as const;
export const MIN_GROUP_SIZE = 5;
type View = ReturnType<typeof canonicalCompetencyView>;
export type CoverageMember = {userId: string; active: boolean; positionKey: string|null; teamIds: string[]};
export type CoverageInput = {
  organizationId: string; members: CoverageMember[]; views: ReadonlyMap<string, View>;
  filters?: {team?: string|null; position?: string|null}; minGroupSize?: number;
};
type Counts = {withTarget: number; metTarget: number; belowTargetReviewed: number; insufficient: number; pendingReview: number; unavailable: number};
export type CoverageCell = {key: CompetencyKey; name: string} & (
  | {suppressed: true; reason: 'small_population'|'complement_too_small'|'no_target'}
  | ({suppressed: false; denominator: number; coverage: {lower: number; upper: number}} & Counts));

export function teamCoverage(input: CoverageInput) {
  const k = Math.max(MIN_GROUP_SIZE, input.minGroupSize ?? MIN_GROUP_SIZE);
  for (const view of input.views.values())
    if (view.context.kind !== 'organization' || view.context.id !== input.organizationId) throw Error('CROSS_CONTEXT_VIEW');
  // Inactive/withdrawn members never count, even if a stale view exists.
  const population = input.members.filter(m => m.active
    && (!input.filters?.team || m.teamIds.includes(input.filters.team))
    && (!input.filters?.position || m.positionKey === input.filters.position));
  // Differencing protection: if a filter leaves out only 1..k-1 active people, comparing
  // this read with the unfiltered one would reveal that small complement.
  const active = input.members.filter(m => m.active).length;
  const complement = active - population.length;
  const complementLeak = complement > 0 && complement < k;
  const cells: CoverageCell[] = (Object.keys(COMPETENCIES) as CompetencyKey[]).map(key => {
    const counts: Counts = {withTarget: 0, metTarget: 0, belowTargetReviewed: 0, insufficient: 0, pendingReview: 0, unavailable: 0};
    for (const member of population) {
      const row = input.views.get(member.userId)?.competencies.find(c => c.key === key);
      if (!row) { counts.unavailable++; continue; } // missing read = unknown, never zero.
      if (row.requiredLevel === null) continue;
      counts.withTarget++;
      if (row.validatedLevel !== null && row.validatedLevel >= row.requiredLevel) counts.metTarget++;
      else if (row.reviewState === 'pending_review') counts.pendingReview++;
      else if (row.validatedLevel !== null && row.independentCaseCount >= 3 && row.reviewState === 'reviewed') counts.belowTargetReviewed++;
      else counts.insufficient++;
    }
    const denominator = counts.withTarget + counts.unavailable;
    if (population.length < k || denominator < k) return {key, name: COMPETENCIES[key], suppressed: true, reason: 'small_population'};
    if (complementLeak) return {key, name: COMPETENCIES[key], suppressed: true, reason: 'complement_too_small'};
    if (!counts.withTarget) return {key, name: COMPETENCIES[key], suppressed: true, reason: 'no_target'};
    const unknown = counts.insufficient + counts.pendingReview + counts.unavailable;
    return {key, name: COMPETENCIES[key], suppressed: false, denominator, ...counts,
      // Bounds, not a point estimate: every unknown could fall on either side.
      coverage: {lower: round(counts.metTarget / denominator), upper: round((counts.metTarget + unknown) / denominator)}};
  });
  return {version: COVERAGE_MODEL_VERSION, kind: 'observed' as const, organizationId: input.organizationId,
    population: population.length < k || complementLeak ? null : population.length, minGroupSize: k, cells,
    disclaimer: 'training_coverage_not_productivity' as const};
}
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Evolution by period: each snapshot is an as-of read of the same authorized population. */
export function coverageEvolution(snapshots: {at: string; input: CoverageInput}[]) {
  return [...snapshots].sort((a, b) => a.at.localeCompare(b.at)).map(s => ({at: s.at, coverage: teamCoverage(s.input)}));
}

/** "If we train N people in X, what coverage COULD change?" Hypothetical, labeled, bounded
 * by the people currently without a validated target; never an individual prediction. */
export function hypotheticalCoverage(observed: ReturnType<typeof teamCoverage>, scenario: {competency: CompetencyKey; peopleReachingTarget: number}) {
  const cell = observed.cells.find(c => c.key === scenario.competency);
  if (!cell || cell.suppressed) return {kind: 'hypothetical' as const, status: 'not_available' as const, competency: scenario.competency};
  const reachable = cell.belowTargetReviewed + cell.insufficient + cell.pendingReview;
  const n = Math.max(0, Math.min(Math.floor(scenario.peopleReachingTarget), reachable));
  return {kind: 'hypothetical' as const, status: 'scenario' as const, competency: scenario.competency, assumedPeople: n, reachable,
    observedLower: cell.coverage.lower, hypotheticalLower: round((cell.metTarget + n) / cell.denominator),
    assumption: 'people_complete_reviewed_independent_evidence' as const, isPrediction: false as const};
}
