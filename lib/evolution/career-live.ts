import type {CompetencyKey, competencyProfile} from '../competency-matrix.ts';
import {goalProgress, type DevelopmentPlan} from '../development-plan.ts';
import type {PositionRoutesProjection, PositionRoute, RouteCompetencyState} from '../detroid/position-routes.ts';

/**
 * Garciloga Evolution · Frente 3 (Mi carrera viva). Pure view model over the existing
 * position-route what-if projection (Career GPS). Keeps three notions apart:
 *  - currentPosition: the job position recorded by the organization (laboral).
 *  - goal / alternatives: positions the person chose to explore (objetivo profesional).
 *  - plan: learning activities from the published catalog (ruta formativa).
 * The 30/60/90 plan only sequences existing gaps; it promises no promotion or employability.
 */
export const CAREER_LIVE_CONTRACT_VERSION = 1 as const;
export type PlanStep = {window: 30 | 60 | 90; competencies: CompetencyKey[]; activities: string[]};
export type CareerGoalView = {
  positionKey: string; profileVersion: number;
  acquired: CompetencyKey[]; pending: {key: CompetencyKey; state: Exclude<RouteCompetencyState, 'covered'>; currentLevel: number; targetExpected: number}[];
  counts: PositionRoute['counts']; ladder: PositionRoute['ladder'];
};
export type CareerLive = {
  contractVersion: typeof CAREER_LIVE_CONTRACT_VERSION;
  currentPosition: string; goal: CareerGoalView; alternatives: CareerGoalView[]; plan: PlanStep[];
  guarantees: {hypothetical: true; promisesPromotion: false; predictsHiring: false; awardsCompetency: false};
};

// Closest first: a gap that already has evidence, then thin evidence, then nothing recorded yet.
const WINDOW: Record<Exclude<RouteCompetencyState, 'covered'>, 30 | 60 | 90> = {gap_with_evidence: 30, insufficient_evidence: 60, no_evidence: 90};

function goalView(r: PositionRoute): CareerGoalView {
  return {positionKey: r.positionKey, profileVersion: r.profileVersion,
    acquired: r.competencies.filter(c => c.state === 'covered').map(c => c.key),
    pending: r.competencies.filter(c => c.state !== 'covered')
      .map(c => ({key: c.key, state: c.state as Exclude<RouteCompetencyState, 'covered'>, currentLevel: c.currentLevel, targetExpected: c.targetExpected}))
      .sort((a, b) => WINDOW[a.state] - WINDOW[b.state] || (b.targetExpected - b.currentLevel) - (a.targetExpected - a.currentLevel)),
    counts: r.counts, ladder: r.ladder};
}

export function careerLive(projection: PositionRoutesProjection, goalKey: string): CareerLive {
  if (!projection || projection.kind !== 'position_route_what_if' || projection.guarantees?.hypothetical !== true) throw new Error('INVALID_CAREER_PROJECTION');
  const goalRoute = projection.routes.find(r => r.positionKey === goalKey);
  if (!goalRoute) throw new Error('INVALID_CAREER_GOAL');
  const goal = goalView(goalRoute);
  const used = new Set<string>();
  const plan = ([30, 60, 90] as const).map((window): PlanStep => {
    const competencies = goal.pending.filter(p => WINDOW[p.state] === window).map(p => p.key);
    const activities = goalRoute.opportunities.filter(o => !used.has(o.activityKey) && o.addresses.some(k => competencies.includes(k)))
      .slice(0, 2).map(o => (used.add(o.activityKey), o.activityKey));
    return {window, competencies, activities};
  });
  return {contractVersion: CAREER_LIVE_CONTRACT_VERSION, currentPosition: projection.currentPosition.positionKey, goal,
    alternatives: projection.routes.filter(r => r !== goalRoute).map(goalView), plan,
    guarantees: {hypothetical: true, promisesPromotion: false, predictsHiring: false, awardsCompetency: false}};
}

export function evolutionCareerEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_CAREER === '1';
}

/**
 * Garciloga Evolution · Frente 3 · goals already agreed in the existing development plan
 * (learning_development_plans + goalProgress). Read-only; progress uses the canonical summary.
 */
export type PlanGoalView = {planId: string; key: CompetencyKey; target: number; level: number; met: boolean; activity: string; dueAt: string; overdue: boolean; state: DevelopmentPlan['state']};
export function activePlanGoals(plans: readonly DevelopmentPlan[], userId: string, summary: ReturnType<typeof competencyProfile>, now = new Date()): PlanGoalView[] {
  return plans.filter(p => p.user_id === userId && p.state !== 'commented')
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3)
    .flatMap(p => p.goals.map(g => {
      const pr = goalProgress(g, summary);
      return {planId: p.id, key: g.key as CompetencyKey, target: g.target, level: pr.level, met: pr.met, activity: g.activity, dueAt: p.due_at,
        overdue: !pr.met && Date.parse(p.due_at) < now.getTime(), state: p.state};
    }));
}
