/**
 * Frente 3 · Tecnología y proyectos — 36-chapter arcs for six positions.
 *
 * Each arc = the six PR #432 stages (orders 1–6, unchanged, level 1) followed by
 * 30 F3 chapters (orders 7–36, levels 2–6). Because the six original chapters are
 * an exact prefix, attempts stored against `positionArc` replay unchanged.
 * Status is DRAFT; nothing here is routed to a public surface.
 */
import {positionArc} from '../../position-trees.ts';
import {projectCausalGraph} from '../../causal-graph.ts';
import type {AuthoredChapter} from '../../narrative/types.ts';
import {replaySeason,type ReplayedChapter,type SeasonAttempt} from '../../narrative/season-runtime.ts';
import {compileChapter} from '../../narrative/compiler.ts';
import {F3_FIRST_ORDER,F3_LAST_ORDER,F3_SCHEDULE,buildChapter,levelOf,monthOf,threadFlag,watchFlag} from './builder.ts';
import type {PositionProfile} from './types.ts';
import {DEVELOPER} from './developer.ts';
import {TECH_SUPPORT_L1} from './tech-support-l1.ts';
import {TECH_SUPPORT_L2} from './tech-support-l2.ts';
import {TECH_SUPPORT_L3} from './tech-support-l3.ts';
import {PRE_SALES} from './pre-sales.ts';
import {PROJECT_MANAGER} from './project-manager.ts';

export {F3_SCHEDULE,F3_FIRST_ORDER,F3_LAST_ORDER,levelOf,monthOf} from './builder.ts';
export const F3_POSITIONS = Object.freeze(['developer','tech_support_l1','tech_support_l2','tech_support_l3','pre_sales','project_manager'] as const);
export type F3Position = typeof F3_POSITIONS[number];
export const F3_ARC_LENGTH = 36;
export const F3_MIN_AGGREGATE = 5;

const PROFILES: Readonly<Record<F3Position, PositionProfile>> = {
  developer: DEVELOPER, tech_support_l1: TECH_SUPPORT_L1, tech_support_l2: TECH_SUPPORT_L2,
  tech_support_l3: TECH_SUPPORT_L3, pre_sales: PRE_SALES, project_manager: PROJECT_MANAGER,
};

function known(position: string): asserts position is F3Position {
  if (!(F3_POSITIONS as readonly string[]).includes(position)) throw new Error('UNKNOWN_F3_POSITION');
}

const cache = new Map<F3Position, readonly AuthoredChapter[]>();
/** The 30 F3 chapters only (orders 7–36). */
export function f3Chapters(position: F3Position): readonly AuthoredChapter[] {
  known(position);
  const hit = cache.get(position); if (hit) return hit;
  const p = PROFILES[position];
  if (p.chapters.length !== F3_LAST_ORDER - F3_FIRST_ORDER + 1) throw new Error('F3_CHAPTER_COUNT:' + position);
  const out = Object.freeze(p.chapters.map((spec, i) => buildChapter(position, p, spec, F3_FIRST_ORDER + i)));
  cache.set(position, out);
  return out;
}
/** Full 36-chapter arc (PR #432 stages + F3). Editorial candidate; never bypass status/entitlement. */
export function f3Arc(position: F3Position): readonly AuthoredChapter[] {
  return Object.freeze([...positionArc(position), ...f3Chapters(position)]);
}
export function f3Profile(position: F3Position) { known(position); const p = PROFILES[position]; return {metric: p.metric, secondary: p.secondary, threads: p.threads}; }

export function f3Manifest() {
  return F3_POSITIONS.map(position => ({position, status: 'draft' as const, metric: PROFILES[position].metric, secondary: PROFILES[position].secondary,
    chapters: f3Chapters(position).map(ch => ({key: ch.key, order: ch.order, month: monthOf(ch.order), level: levelOf(ch.order),
      title: ch.title['es-MX'], plants: F3_SCHEDULE[ch.order][0], echoes: F3_SCHEDULE[ch.order][1]}))}));
}

/**
 * Private learning projection over the participant's OWN replayed attempt.
 * Fictional simulation only: never job productivity, never competency certification.
 */
export function f3LearningProjection(position: F3Position, played: readonly ReplayedChapter[]) {
  const arc = f3Arc(position);
  if (played.length > arc.length || played.some((p, i) => p.chapter.key !== arc[i].key)) throw new Error('INVALID_F3_HISTORY');
  const finished = played.filter(p => p.state.finished);
  const levels = [1,2,3,4,5,6].map(level => {
    const rows = played.filter(p => levelOf(p.chapter.order) === level);
    const events = rows.flatMap(p => p.state.events);
    return {level, chapters: rows.length, finished: rows.filter(p => p.state.finished).length, decisions: events.length,
      averageConfidence: events.length ? Math.round(events.reduce((n, e) => n + e.confidence, 0) / events.length) : 0,
      guidedShare: events.length ? Math.round(events.filter(e => e.assistance === 'guided').length / events.length * 100) : 0,
      /** Reviewable evidence: share of decisions whose written reason has ≥ 40 characters. */
      substantiatedReasonShare: events.length ? Math.round(events.filter(e => e.reason.trim().length >= 40).length / events.length * 100) : 0};
  });
  const ev = (node: string, choice: string) => played.reduce((n, p) => n + p.state.events.filter(e => e.node === node && e.choice === choice).length, 0);
  const echoesFaced = ev('echo','repair') + ev('echo','contain') + ev('echo','defer');
  const world = played.at(-1)?.worldAfter;
  const open = (['A','B','C','D','E','F'] as const).filter(t => world?.flags.includes(threadFlag(position, t)));
  const watched = (['A','B','C','D','E','F'] as const).filter(t => world?.flags.includes(watchFlag(position, t)));
  const graph = projectCausalGraph(played);
  return {position, totalChapters: arc.length, chaptersFinished: finished.length,
    completionPercent: Math.round(finished.length / arc.length * 100),
    complexityExposure: finished.reduce((n, p) => n + levelOf(p.chapter.order), 0), maxComplexity: arc.reduce((n, c) => n + levelOf(c.order), 0),
    decisions: played.reduce((n, p) => n + p.state.events.length, 0),
    delayedConsequencesFaced: echoesFaced, consequencesResolved: ev('echo','repair') + ev('recovery','repair') + ev('legacy-recovery','rectify'),
    partialRecoveries: ev('echo','contain'), deferred: ev('echo','defer'),
    discriminatingTests: ev('conflict','discriminate'), historicalLinks: graph.edges.filter(e => e.kind === 'carry' && e.crossChapter).length,
    openThreads: open.length, watchedThreads: watched.length, levels,
    basis: 'fictional_simulation' as const, notJobPerformance: true, notCompetencyEvidence: true};
}
export type ScopedF3Projection = ReturnType<typeof f3LearningProjection> & {organizationId: string};

/** Caller MUST authorize organization scope first. Cells under five participants are suppressed. */
export function f3AggregateProjection(organizationId: string, rows: readonly ScopedF3Projection[]) {
  if (!organizationId || rows.length > 10000 || rows.some(r => r.organizationId !== organizationId)) throw new Error('INVALID_ANALYTICS_SCOPE');
  return F3_POSITIONS.flatMap(position => {
    const g = rows.filter(r => r.position === position);
    if (g.length < F3_MIN_AGGREGATE) return [];
    const avg = (fn: (r: ScopedF3Projection) => number) => Math.round(g.reduce((n, r) => n + fn(r), 0) / g.length);
    return [{position, participants: g.length, averageCompletion: avg(r => r.completionPercent),
      averageComplexityExposure: avg(r => r.complexityExposure), averageConsequencesResolved: avg(r => r.consequencesResolved),
      averagePartialRecoveries: avg(r => r.partialRecoveries), basis: 'fictional_simulation' as const, comparisonIsNotRanking: true, notJobPerformance: true}];
  });
}

/**
 * Server-only migration step: an attempt that finished the six PR #432 stages has no
 * open run for chapter 7. Returns a NEW attempt with that run appended (existing runs
 * and commands untouched). Caller must authorize the owner and persist with revision checks.
 */
export function continueIntoF3<A extends SeasonAttempt>(position: F3Position, attempt: A, arc: readonly AuthoredChapter[] = f3Arc(position)): A {
  const played = replaySeason(arc, attempt);
  if (played.length === 0 || played.length >= arc.length || !played.at(-1)!.state.finished) throw new Error('NOTHING_TO_CONTINUE');
  const next = arc[played.length];
  const compiled = compileChapter(next, {role: attempt.role, experience: attempt.experience, world: played.at(-1)!.worldAfter});
  return {...attempt, runs: [...attempt.runs, {chapterKey: next.key, scenarioId: compiled.scenario.id, version: compiled.scenario.version, commands: []}]};
}
