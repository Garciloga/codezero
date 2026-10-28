import {COMPETENCIES, type CompetencyKey, type competencyProfile} from '../competency-matrix.ts';
import {validDevelopmentGoals, type DevelopmentGoal} from '../development-plan.ts';
import type {PositionRoute, RouteCompetencyState} from './position-routes.ts';

/**
 * Draft goals for the EXISTING development-plan flow (app/api/development-plan: a manager
 * proposes, the person accepts or comments). Detroid only pre-fills up to three goals that
 * satisfy the same rules the API enforces: validDevelopmentGoals, and an activity whose
 * competencies include the goal key (findTrainingActivity). It never stores, proposes,
 * accepts or assigns anything, and it is not a performance judgement.
 */
export const DEVELOPMENT_PLAN_DRAFT_CONTRACT_VERSION = 1 as const;
export type DraftActivity = {key: string; competencies: readonly string[]};
export type DraftGoalRationale = {key: CompetencyKey; state: RouteCompetencyState; targetPosition: string | null; currentLevel: number};
export type DevelopmentPlanDraft = {
  contractVersion: typeof DEVELOPMENT_PLAN_DRAFT_CONTRACT_VERSION;
  kind: 'development_plan_draft';
  goals: DevelopmentGoal[];
  rationale: DraftGoalRationale[];
  status: 'drafted' | 'nothing_to_suggest';
  guarantees: {persists: false; requiresManagerProposal: true; requiresLearnerAcceptance: true; assignsActivity: false; performanceJudgement: false};
};

const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
const MAX_GOALS = 3, MAX_ACTIVITIES = 2000;
// Closest reachable first: reviewed gaps, then too little evidence, then none at all.
const PRIORITY: Record<RouteCompetencyState, number> = {gap_with_evidence: 0, insufficient_evidence: 1, no_evidence: 2, covered: 9};
function fail(code: string): never { throw new Error(code); }

export function draftDevelopmentGoals(input: {
  summary: ReturnType<typeof competencyProfile>;
  /** A route from projectPositionRoutes; or null to work from the current job profile's expectations. */
  route: PositionRoute | null;
  activities: readonly DraftActivity[];
}): DevelopmentPlanDraft {
  const {summary, route, activities} = input;
  if (!summary || !Array.isArray(summary.competencies) || summary.competencies.length !== KEYS.length) fail('INVALID_COMPETENCY_SUMMARY');
  if (!Array.isArray(activities) || activities.length > MAX_ACTIVITIES) fail('INVALID_DRAFT_ACTIVITIES');
  for (const a of activities)
    if (!a || typeof a.key !== 'string' || !a.key || a.key.length > 120 || !Array.isArray(a.competencies)) fail('INVALID_DRAFT_ACTIVITIES');

  type Candidate = {key: CompetencyKey; state: RouteCompetencyState; current: number; target: number};
  const level = new Map(summary.competencies.map(c => [c.key, c]));
  let candidates: Candidate[];
  if (route) {
    if (!Array.isArray(route.competencies) || route.competencies.length !== KEYS.length) fail('INVALID_POSITION_ROUTE');
    candidates = route.competencies.map(c => {
      // The route must describe the same person's current levels; otherwise it is stale or foreign.
      if (level.get(c.key)?.level !== c.currentLevel) fail('STALE_POSITION_ROUTE');
      return {key: c.key, state: c.state, current: c.currentLevel, target: c.targetExpected};
    });
  } else {
    candidates = summary.competencies.map(c => {
      const target = c.expected ?? 0;
      const state: RouteCompetencyState = c.count === 0 ? 'no_evidence' : c.count < 3 ? 'insufficient_evidence'
        : c.level >= target ? 'covered' : 'gap_with_evidence';
      return {key: c.key, state, current: c.level, target};
    });
  }
  const open = candidates
    .filter(c => c.state !== 'covered' && c.target >= 1 && c.target <= 4 && c.target > c.current)
    .sort((a, b) => PRIORITY[a.state] - PRIORITY[b.state] || (a.target - a.current) - (b.target - b.current) || (a.key < b.key ? -1 : 1));

  const goals: DevelopmentGoal[] = [], rationale: DraftGoalRationale[] = [];
  const openKeys = new Set(open.map(c => c.key));
  for (const c of open) {
    if (goals.length === MAX_GOALS) break;
    // An activity that trains this competency; prefer one that also helps other open gaps.
    const activity = activities
      .filter(a => a.competencies.includes(c.key))
      .map(a => ({a, extra: a.competencies.filter((k: string) => k !== c.key && openKeys.has(k as CompetencyKey)).length}))
      .sort((x, y) => y.extra - x.extra || (x.a.key < y.a.key ? -1 : 1))[0]?.a;
    if (!activity) continue; // never invent an activity
    goals.push({key: c.key, target: c.target, baseline: c.current, activity: activity.key});
    rationale.push({key: c.key, state: c.state, targetPosition: route?.positionKey ?? null, currentLevel: c.current});
  }
  // Same validator the API runs before storing a proposal.
  if (goals.length && !validDevelopmentGoals(goals)) fail('INVALID_DRAFT_GOALS');
  return {contractVersion: DEVELOPMENT_PLAN_DRAFT_CONTRACT_VERSION, kind: 'development_plan_draft', goals, rationale,
    status: goals.length ? 'drafted' : 'nothing_to_suggest',
    guarantees: {persists: false, requiresManagerProposal: true, requiresLearnerAcceptance: true, assignsActivity: false, performanceJudgement: false}};
}
