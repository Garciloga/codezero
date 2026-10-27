import {COMPETENCIES,type CompetencyEvidence,type CompetencyKey,type EvidenceKind} from './competency-matrix.ts';
import type {DevelopmentGoal} from './development-plan.ts';
import type {canonicalCompetencyView} from './detroid/competency-view.ts';

/** G2 · Deterministic, explainable recommender over the REAL catalog. Pure: the
 * caller passes an authorized canonical view and catalog entries whose status and
 * entitlement were resolved on the server. A recommendation is never an assignment,
 * never changes a level and never unlocks content. */
export const RECOMMENDER_VERSION = 'learning-recommender-v1' as const;
export const MAX_RECOMMENDATIONS = 3;

export type CatalogStatus = 'published'|'draft'|'retired'|'beta'|'disabled';
export type CatalogItem = {
  activityKey: string; title: string; href: string; competencies: CompetencyKey[]; kind: EvidenceKind;
  level: number; status: CatalogStatus; entitled: boolean; locales: string[];
  /** Base activity a reevaluation requires (reviewed, 30+ days old). */
  reevaluationOf?: string|null;
  /** Reachable only through an active corporate assignment: a suggestion cannot open it. */
  requiresAssignment?: boolean;
};
export type CompletedActivity = {activityKey: string; completedAt: string; humanReviewed: boolean};
export type RecommendationControl = {activityKey: string; state: 'dismissed'|'snoozed'; until?: string|null};
export type ReasonCode = 'accepted_plan_goal'|'insufficient_evidence_for_target'|'observed_gap_after_review'|'diversify_evidence'|'reevaluation_due'|'exploratory_start';
export type ExclusionReason = 'not_published'|'not_entitled'|'already_completed'|'awaiting_review'|'already_assigned'|'dismissed'|'snoozed'|'prerequisite_pending'|'no_competency_link'|'requires_assignment';

export type RecommendationInput = {
  view: ReturnType<typeof canonicalCompetencyView>; catalog: CatalogItem[];
  completed: CompletedActivity[]; pendingReviewActivityKeys: string[]; assignedActivityKeys: string[];
  /** Goals of ACCEPTED development plans in the same context only. */
  planGoals: DevelopmentGoal[]; controls: RecommendationControl[];
  locale: string; now: Date; limit?: number;
};
type Need = {key: CompetencyKey; reason: ReasonCode; targetLevel: number; priority: number};
const DAY = 86400000;
const PRIORITY: Record<ReasonCode, number> = {accepted_plan_goal: 0, reevaluation_due: 1, insufficient_evidence_for_target: 2, observed_gap_after_review: 3, diversify_evidence: 4, exploratory_start: 5};

export function itemExclusion(item: CatalogItem, input: RecommendationInput): ExclusionReason|null {
  const now = input.now.getTime();
  if (item.status !== 'published') return 'not_published';
  if (item.requiresAssignment) return 'requires_assignment';
  if (!item.entitled) return 'not_entitled';
  if (!item.competencies.length) return 'no_competency_link';
  if (input.pendingReviewActivityKeys.includes(item.activityKey)) return 'awaiting_review';
  if (input.assignedActivityKeys.includes(item.activityKey)) return 'already_assigned';
  if (input.completed.some(c => c.activityKey === item.activityKey)) return 'already_completed';
  if (item.reevaluationOf) {
    const base = input.completed.find(c => c.activityKey === item.reevaluationOf);
    if (!base || !base.humanReviewed || now - Date.parse(base.completedAt) < 30 * DAY) return 'prerequisite_pending';
  }
  const control = input.controls.filter(c => c.activityKey === item.activityKey);
  if (control.some(c => c.state === 'dismissed')) return 'dismissed';
  if (control.some(c => c.state === 'snoozed' && (!c.until || Date.parse(c.until) > now))) return 'snoozed';
  return null;
}

/** Ordered training needs (roadmap E2.2): accepted plan → insufficient evidence → reviewed gap → diversity. */
export function learningNeeds(input: RecommendationInput) {
  const out: Need[] = [], suppressed: {key: CompetencyKey; reason: 'awaiting_human_review'|'target_met'}[] = [];
  for (const row of input.view.competencies) {
    // Pending human review: wait for it instead of piling up practice on the same signal.
    if (row.reviewState === 'pending_review') { suppressed.push({key: row.key, reason: 'awaiting_human_review'}); continue; }
    const goal = input.planGoals.find(g => g.key === row.key);
    const level = row.validatedLevel ?? 0;
    if (goal && !(row.independentCaseCount >= 3 && level >= goal.target)) { out.push({key: row.key, reason: 'accepted_plan_goal', targetLevel: goal.target, priority: PRIORITY.accepted_plan_goal}); continue; }
    if (row.requiredLevel === null) continue;
    if (row.validatedLevel !== null && row.validatedLevel >= row.requiredLevel) { suppressed.push({key: row.key, reason: 'target_met'}); continue; }
    if (row.validatedLevel === null || row.independentCaseCount < 3) {
      out.push({key: row.key, reason: row.evidenceCount && row.evidenceDiversity.activities < 3 ? 'diversify_evidence' : 'insufficient_evidence_for_target',
        targetLevel: row.requiredLevel, priority: row.evidenceCount && row.evidenceDiversity.activities < 3 ? PRIORITY.diversify_evidence : PRIORITY.insufficient_evidence_for_target});
    } else if (row.reviewState === 'reviewed') {
      out.push({key: row.key, reason: 'observed_gap_after_review', targetLevel: row.requiredLevel, priority: PRIORITY.observed_gap_after_review});
    }
  }
  return {needs: out.sort((a, b) => a.priority - b.priority || (b.targetLevel - a.targetLevel) || a.key.localeCompare(b.key)), suppressed};
}

export function recommendLearning(input: RecommendationInput) {
  if (!Number.isFinite(input.now.getTime())) throw Error('INVALID_READ_TIME');
  const limit = Math.max(0, Math.min(MAX_RECOMMENDATIONS, input.limit ?? MAX_RECOMMENDATIONS));
  const excluded = new Map<string, ExclusionReason>();
  const eligible = [...input.catalog].sort((a, b) => a.activityKey.localeCompare(b.activityKey)).filter(item => {
    const reason = itemExclusion(item, input); if (reason) excluded.set(item.activityKey, reason); return !reason;
  });
  const {needs: list, suppressed} = learningNeeds(input);
  const noProfile = input.view.profileVersion === null && !input.planGoals.length;
  const noData = input.view.competencies.every(c => c.reviewState === 'no_data');
  // Without a role profile and data, offer one exploratory start (common trunk), never a "low performance" message.
  if (noProfile && noData) for (const row of input.view.competencies) list.push({key: row.key, reason: 'exploratory_start', targetLevel: 1, priority: PRIORITY.exploratory_start});
  const used = new Set<string>(), covered = new Set<CompetencyKey>();
  const recommendations = [];
  // Reevaluations first when due: a distinct case is the only way to show sustained skill.
  const reevaluations = eligible.filter(i => i.reevaluationOf);
  for (const item of reevaluations) {
    if (recommendations.length >= limit) break;
    const key = item.competencies.find(k => !covered.has(k) && !suppressed.some(s => s.key === k && s.reason === 'awaiting_human_review'));
    if (!key) continue;
    used.add(item.activityKey); covered.add(key);
    recommendations.push(build(item, key, ['reevaluation_due'], input));
  }
  for (const need of list) {
    if (recommendations.length >= limit) break;
    if (covered.has(need.key)) continue; // one recommendation per competency: no contradictory advice.
    const row = input.view.competencies.find(c => c.key === need.key)!;
    const seen = new Set(input.completed.map(c => c.activityKey));
    const pick = eligible.filter(i => !used.has(i.activityKey) && !i.reevaluationOf && i.competencies.includes(need.key)
      // An exercise cannot raise a level above 1; gaps against reviewed targets need deliverables or projects.
      && (need.reason === 'exploratory_start' || need.targetLevel <= 1 || i.kind !== 'exercise'))
      .sort((a, b) => Number(seen.has(a.activityKey)) - Number(seen.has(b.activityKey))
        || Math.abs(a.level - Math.max(0, (row.validatedLevel ?? 0))) - Math.abs(b.level - Math.max(0, (row.validatedLevel ?? 0)))
        || a.level - b.level || a.activityKey.localeCompare(b.activityKey))[0];
    if (!pick) continue;
    used.add(pick.activityKey); covered.add(need.key);
    recommendations.push(build(pick, need.key, [need.reason], input));
  }
  return {
    version: RECOMMENDER_VERSION, readAt: input.now.toISOString(), context: input.view.context,
    recommendations, suppressed,
    excluded: [...excluded].map(([activityKey, reason]) => ({activityKey, reason})),
    isAssignment: false as const, changesLevels: false as const,
  };
}

function build(item: CatalogItem, key: CompetencyKey, reasonCodes: ReasonCode[], input: RecommendationInput) {
  const row = input.view.competencies.find(c => c.key === key)!;
  const uncertainty = row.reviewState !== 'reviewed' ? 'insufficient' as const : row.independentCaseCount < 3 ? 'medium' as const : 'low' as const;
  const ctx = input.view.context.id ?? 'individual';
  return {
    id: [RECOMMENDER_VERSION, ctx, key, item.activityKey].join(':'),
    state: 'proposed' as const, targetCompetency: key, competencyName: COMPETENCIES[key],
    activityKey: item.activityKey, title: item.title, href: item.href, kind: item.kind,
    reasonCodes, evidenceRefs: [...row.sourceRefs], uncertainty,
    currentValidatedLevel: row.validatedLevel, targetLevel: row.requiredLevel,
    requiresReview: item.kind !== 'exercise',
    // Content is Spanish-first today; flag instead of silently hiding it.
    languageNotice: !item.locales.includes(input.locale),
    closesWhen: 'new_independent_reviewed_evidence' as const,
    canDismiss: true as const, canSnooze: true as const,
  };
}
export type LearningRecommendation = ReturnType<typeof recommendLearning>['recommendations'][number];

/** Signals derived from the same authorized evidence snapshot (no extra reads). */
export function recommendationSignals(evidence: CompetencyEvidence[]) {
  const byActivity = new Map<string, typeof evidence>();
  for (const e of evidence) byActivity.set(e.activity_key, [...(byActivity.get(e.activity_key) ?? []), e]);
  const completed: CompletedActivity[] = [], pending: string[] = [];
  for (const [activityKey, rows] of [...byActivity].sort(([a], [b]) => a.localeCompare(b))) {
    const human = rows.filter(e => e.review_source === 'manager' || e.review_source === 'admin');
    const latest = [...(human.length ? human : rows)].sort((a, b) => b.observed_at.localeCompare(a.observed_at))[0];
    completed.push({activityKey, completedAt: latest.observed_at, humanReviewed: human.length > 0});
    if (!human.length && rows.some(e => e.review_source === 'self' && e.kind !== 'exercise')) pending.push(activityKey);
  }
  return {completed, pendingReviewActivityKeys: pending};
}
