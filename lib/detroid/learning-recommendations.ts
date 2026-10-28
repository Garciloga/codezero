import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import type {DevelopmentGoal} from '../development-plan.ts';
import type {diagnoseCompetencyCoverage} from './competency-coverage.ts';
import {utcAfter,utcBefore} from './utc-precision.ts';

/** Pure recommendation contract. Its snapshots MUST be built by trusted, live
 * academic catalog, entitlement and enrollment readers, never request JSON.
 * Passing booleans here is not a substitute for RLS or authorization. */
export type LearningRecommendationScope = {
  subjectUserId: string;
  organizationId: string | null;
  canRecommend: boolean;
};
export type LearningCatalogItem = {
  id: string;
  source: 'published_course' | 'role_training' | 'detroid_scenario';
  kind: 'course' | 'practice' | 'scenario';
  version: number;
  title: string;
  competencies: readonly CompetencyKey[];
  prerequisiteIds: readonly string[];
  publication: 'published' | 'draft' | 'archived';
  featureEnabled: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
  /** Resolved for this subject and context by the caller's trusted server. */
  access: {
    subjectUserId: string;
    organizationId: string | null;
    canView: boolean;
    canStart: boolean;
    enrollment: 'eligible' | 'not_required' | 'denied';
    entitlementActive: boolean;
  };
};
export type AuthorizedLearningCatalog = {
  subjectUserId: string;
  organizationId: string | null;
  revision: string;
  checkedAt: string;
  complete: true;
  items: readonly LearningCatalogItem[];
  completedItemIds: readonly string[];
};
export type LearningReason =
  | 'selected_goal' | 'reviewed_gap' | 'more_evidence_needed'
  | 'awaiting_human_review' | 'explore_without_evidence' | 'goal_reinforcement';
export type LearningRecommendation = {
  activityId: string;
  activityKind: LearningCatalogItem['kind'];
  activitySource: LearningCatalogItem['source'];
  title: string;
  publishedVersion: number;
  competencies: CompetencyKey[];
  reasonCodes: LearningReason[];
  evidenceRefs: string[];
  explanation: {
    /** Evidence-based/unknown distinctions are carried to translation/UI. */
    evidenceStatus: 'sufficient' | 'incomplete' | 'pending_review' | 'no_evidence';
    objectiveTarget: number | null;
    documentedGap: boolean | null;
  };
  provenance: {catalogRevision: string; catalogCheckedAt: string; coverageReadAt: string};
  requiresUserAction: true;
  assignsActivity: false;
  enrollsUser: false;
  awardsCompetency: false;
};
export type LearningRecommendationInput = {
  scope: LearningRecommendationScope;
  coverage: ReturnType<typeof diagnoseCompetencyCoverage>;
  catalog: AuthorizedLearningCatalog;
  goals: readonly Pick<DevelopmentGoal, 'key' | 'target'>[];
  limit?: number;
  /** Optional continuity hints from an authorized history read. Does not grant access. */
  priorityActivityIds?: readonly string[];
  /** Authorized history says these wait for review/completion: deprioritize, never bypass access. */
  deferredActivityIds?: readonly string[];
  now?: Date;
};
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const stamp = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 19) === v.slice(0, 19);
const scopeEquals = (scope: LearningRecommendationScope, userId: string, org: string | null) =>
  scope.subjectUserId === userId && scope.organizationId === org;
const snapshotCurrent = (at: string, now: Date) =>
  stamp(at) && !utcAfter(at,now.toISOString()) &&
  !utcBefore(at,new Date(now.getTime()-120000).toISOString());

/** Deterministic, no writes. Suggestions are NOT assignments or enrollment.
 * If either snapshot is unavailable, expired, or cross-context: fail closed. */
export function recommendLearningActivities(input: LearningRecommendationInput): LearningRecommendation[] {
  const {scope, coverage, catalog, goals} = input;
  const priorityActivityIds = input.priorityActivityIds ?? [];
  const deferredActivityIds = input.deferredActivityIds ?? [];
  const now = input.now ?? new Date();
  const limit = input.limit ?? 5;
  if (scope?.canRecommend !== true || !scope.subjectUserId?.trim() ||
      (scope.organizationId !== null && !scope.organizationId?.trim())) throw Error('FORBIDDEN');
  if (!Number.isFinite(now.getTime()) || !Number.isInteger(limit) || limit < 1 || limit > 50)
    throw Error('INVALID_RECOMMENDATION_REQUEST');
  if (!catalog || catalog.complete !== true || !scopeEquals(scope, catalog.subjectUserId, catalog.organizationId) ||
      !ID.test(catalog.revision || '') || !snapshotCurrent(catalog.checkedAt, now))
    throw Error('CATALOG_UNAVAILABLE');
  if (!coverage || !snapshotCurrent(coverage.readAt, now) ||
      (scope.organizationId === null
        ? coverage.context?.kind !== 'individual' || coverage.context.id !== null
        : coverage.context?.kind !== 'organization' || coverage.context.id !== scope.organizationId))
    throw Error('COVERAGE_UNAVAILABLE');
  // The caller must acquire both projections under the same authorized read clock.
  // Equality is necessary for consistency, not proof of database atomicity or RLS.
  if (catalog.checkedAt !== coverage.readAt) throw Error('INCONSISTENT_RECOMMENDATION_READ');
  if (!Array.isArray(catalog.items) || catalog.items.length > 5000 ||
      !Array.isArray(catalog.completedItemIds) || catalog.completedItemIds.length > 50000 ||
      !Array.isArray(goals) || goals.length > 10 || !Array.isArray(coverage.competencies) ||
      !Array.isArray(priorityActivityIds) || priorityActivityIds.length > 5000 ||
      priorityActivityIds.some((id: unknown) => typeof id !== 'string' || !ID.test(id)) ||
      new Set(priorityActivityIds).size !== priorityActivityIds.length ||
      !Array.isArray(deferredActivityIds) || deferredActivityIds.length > 5000 ||
      deferredActivityIds.some((id: unknown) => typeof id !== 'string' || !ID.test(id)) ||
      new Set(deferredActivityIds).size !== deferredActivityIds.length ||
      priorityActivityIds.some(id => deferredActivityIds.includes(id)))
    throw Error('INVALID_RECOMMENDATION_INPUT');
  if (coverage.competencies.some(row => !row || typeof row.key !== 'string' ||
      !Object.hasOwn(COMPETENCIES,row.key) ||
      !Array.isArray(row.sourceRefs) ||
      row.sourceRefs.some(ref => typeof ref !== 'string' || !ref.trim()) ||
      new Set(row.sourceRefs).size !== row.sourceRefs.length ||
      !Number.isSafeInteger(row.independentCaseCount) || row.independentCaseCount < 0 ||
      row.independentCaseCount > row.sourceRefs.length))
    throw Error('INVALID_COVERAGE_SNAPSHOT');
  const coverageByKey = new Map(coverage.competencies.map(row => [row.key, row]));
  // Canonical read models always cover all competencies; a partial read
  // must not hide missing skills or silently change the planning denominator.
  if (coverageByKey.size !== Object.keys(COMPETENCIES).length ||
      coverageByKey.size !== coverage.competencies.length ||
      !coverage.competencies.every(row =>
        ['sufficient','incomplete','pending_review','no_evidence'].includes(row.state) &&
        (row.state !== 'sufficient' ||
          (row.validatedLevel !== null && row.validatedLevel >= 3 &&
           row.independentCaseCount >= 3 && row.sourceRefs.length >= 3)) &&
        (row.state !== 'incomplete' || row.sourceRefs.length > 0) &&
        (!['no_evidence','pending_review'].includes(row.state) || row.sourceRefs.length === 0) &&
        (row.state === 'sufficient'
          ? row.belowTargetOnReviewedEvidence === (row.requiredLevel === null
            ? null : row.validatedLevel! < row.requiredLevel)
          : row.belowTargetOnReviewedEvidence === null)))
    throw Error('INVALID_COVERAGE_SNAPSHOT');
  const goalByKey = new Map<CompetencyKey, number>();
  for (const goal of goals) {
    if (!goal || !coverageByKey.has(goal.key) || goalByKey.has(goal.key) ||
        !Number.isInteger(goal.target) || goal.target < 1 || goal.target > 4)
      throw Error('INVALID_LEARNING_GOALS');
    goalByKey.set(goal.key, goal.target);
  }
  const allItems = new Map<string, LearningCatalogItem>();
  for (const item of catalog.items) {
    if (!item || typeof item.id !== 'string' || !ID.test(item.id) || allItems.has(item.id) ||
        !Number.isSafeInteger(item.version) || item.version < 1 ||
        typeof item.title !== 'string' || !item.title.trim() ||
        item.title.length > 200 || !['published_course','role_training','detroid_scenario'].includes(item.source) ||
        !['course','practice','scenario'].includes(item.kind) ||
        (item.source === 'published_course' && item.kind !== 'course') ||
        (item.source === 'role_training' && item.kind !== 'practice') ||
        (item.source === 'detroid_scenario' && item.kind !== 'scenario') ||
        !['published','draft','archived'].includes(item.publication) ||
        typeof item.featureEnabled !== 'boolean' ||
        !Array.isArray(item.competencies) || !item.competencies.length ||
        new Set(item.competencies).size !== item.competencies.length ||
        item.competencies.some((key: string) => !(coverageByKey as ReadonlyMap<string, unknown>).has(key)) ||
        !Array.isArray(item.prerequisiteIds) || new Set(item.prerequisiteIds).size !== item.prerequisiteIds.length ||
        item.prerequisiteIds.some((id: unknown) => typeof id !== 'string' || !ID.test(id) || id === item.id) ||
        (item.availableFrom !== null && !stamp(item.availableFrom)) ||
        (item.availableUntil !== null && !stamp(item.availableUntil)) ||
        !item.access || !scopeEquals(scope, item.access.subjectUserId, item.access.organizationId) ||
        typeof item.access.canView !== 'boolean' || typeof item.access.canStart !== 'boolean' ||
        typeof item.access.entitlementActive !== 'boolean' ||
        !['eligible','not_required','denied'].includes(item.access.enrollment))
      throw Error('INVALID_CATALOG_SNAPSHOT');
    allItems.set(item.id, item);
  }
  if (catalog.completedItemIds.some((id: unknown) => typeof id !== 'string' || !ID.test(id)) ||
      new Set(catalog.completedItemIds).size !== catalog.completedItemIds.length)
    throw Error('INVALID_COMPLETION_SNAPSHOT');
  const completed = new Set(catalog.completedItemIds);
  const eligible = [...allItems.values()].filter(item =>
    item.publication === 'published' && item.featureEnabled &&
    item.access.canView && item.access.canStart && item.access.entitlementActive &&
    item.access.enrollment !== 'denied' &&
    (item.kind === 'course' ? item.access.enrollment === 'eligible' :
      item.access.enrollment === 'not_required') &&
    (item.availableFrom === null || !utcAfter(item.availableFrom,now.toISOString())) &&
    (item.availableUntil === null || utcAfter(item.availableUntil,now.toISOString())) &&
    !completed.has(item.id) && item.prerequisiteIds.every(id => completed.has(id) && allItems.has(id)));

  const options = eligible.flatMap(item => {
    const matching = item.competencies.map(key => {
      const row = coverageByKey.get(key)!;
      const requestedTarget = goalByKey.get(key) ?? null;
      // An achieved, sufficiently reviewed objective is not an active gap.
      const goalTarget = requestedTarget !== null && row.state === 'sufficient' &&
        row.validatedLevel !== null && row.validatedLevel >= requestedTarget ? null : requestedTarget;
      const gap = row.state === 'sufficient' ? row.belowTargetOnReviewedEvidence : null;
      const reason: LearningReason = goalTarget !== null ? 'selected_goal'
        : gap === true ? 'reviewed_gap'
        : row.state === 'incomplete' ? 'more_evidence_needed'
        : row.state === 'pending_review' ? 'awaiting_human_review'
        : row.state === 'no_evidence' ? 'explore_without_evidence'
        : 'goal_reinforcement';
      const priority = (goalTarget !== null ? 100 : 0) +
        (gap === true ? 30 : row.state === 'incomplete' ? 20 :
          row.state === 'no_evidence' ? 12 : row.state === 'pending_review' ? 3 : -30);
      return {key, row, goalTarget, gap, reason, priority};
    }// A still-authorized activity already started before the skill was met
    // remains navigable. Its reason is reinforcement, NEVER a fabricated gap.
    ).filter(m => m.priority >= 0 || priorityActivityIds.includes(item.id))
      .sort((a,b) => b.priority - a.priority ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (!matching.length) return [];
    const best = matching[0];
    const reasonCodes: LearningReason[] = [...new Set(matching.map(m => m.reason))];
    return [{
      priority: best.priority, primaryKey: best.key,
      recommendation: {
        activityId:item.id, activityKind:item.kind, activitySource:item.source,
        title:item.title, publishedVersion:item.version,
        competencies: matching.map(m => m.key),
        reasonCodes, evidenceRefs:[...new Set(matching.flatMap(m => m.row.sourceRefs))].sort(),
        explanation: {evidenceStatus:best.row.state, objectiveTarget:best.goalTarget,
          documentedGap:best.gap},
        provenance: {catalogRevision:catalog.revision, catalogCheckedAt:catalog.checkedAt,
          coverageReadAt:coverage.readAt},
        requiresUserAction:true as const, assignsActivity:false as const,
        enrollsUser:false as const, awardsCompetency:false as const,
      },
    }];
  }).sort((a,b) => b.priority - a.priority ||
    (a.recommendation.activityId < b.recommendation.activityId ? -1 :
      a.recommendation.activityId > b.recommendation.activityId ? 1 : 0));

  // Authorized continuity hints never bypass publication, entitlement or prerequisites:
  // only already-eligible options can be promoted into the bounded selection.
  const prioritized = new Set(priorityActivityIds);
  const deferred = new Set(deferredActivityIds);
  const selected: typeof options = [];
  const actionable = options.filter(option => !deferred.has(option.recommendation.activityId));
  for (const option of actionable) {
    if (selected.length === limit) break;
    if (prioritized.has(option.recommendation.activityId)) selected.push(option);
  }
  // The normal diversification pass is unchanged when no continuity hints exist.
  const chosen = new Set<string>(selected.map(option => option.primaryKey));
  for (const option of actionable) {
    if (selected.length === limit) break;
    if (chosen.has(option.primaryKey)) continue;
    chosen.add(option.primaryKey); selected.push(option);
  }
  for (const option of actionable) {
    if (selected.length === limit) break;
    if (!selected.includes(option)) selected.push(option);
  }
  // Pending human review is visible to E only when the actionable pool is
  // exhausted; a full review queue cannot conceal fresh authorized practice.
  for (const option of options) {
    if (selected.length === limit) break;
    if (deferred.has(option.recommendation.activityId)) selected.push(option);
  }
  return selected.map(option => option.recommendation);
}
