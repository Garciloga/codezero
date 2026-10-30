/**
 * Prisma Evolution · F4 bridge: seasons (F2) → personal analytics (F3).
 *
 * Maps the OWNER's replayed season attempts to the F3 `SimulationAttempt` shape
 * (one entry per finished chapter) plus a monthly season summary. Output is
 * simulation behaviour inside fictional cases: it never becomes competency
 * evidence and is never exposed to team or organization views.
 */
import type {SimulationAttempt} from '../detroid/prisma-analytics.ts';
import {projectCausalGraph,CHAPTERS_PER_MONTH} from './causal-graph.ts';
import {text} from './narrative/compiler.ts';
import type {ReplayedChapter,SeasonAttempt} from './narrative/season-runtime.ts';
import type {Locale} from './narrative/types.ts';

export type SeasonSummary = Readonly<{
  attemptId: string;
  role: string;
  chaptersFinished: number;
  monthsCompleted: number;
  currentMonth: number;
  crossChapterConsequences: number;
  lessons: number;
}>;

export function seasonAnalytics(rows: readonly Readonly<{attempt: SeasonAttempt; played: readonly ReplayedChapter[]}>[], locale: Locale = 'es-MX') {
  const attempts: SimulationAttempt[] = [];
  const seasons: SeasonSummary[] = [];
  for (const {attempt, played} of rows) {
    played.forEach((p, i) => {
      if (!p.state.events.length) return;
      attempts.push({
        id: attempt.attemptId + ':' + p.chapter.key,
        scenarioId: p.compiled.scenario.id,
        title: 'Temporada · mes ' + (Math.floor(i / CHAPTERS_PER_MONTH) + 1) + ' · ' + text(p.chapter.title, locale),
        finished: p.state.finished,
        events: p.state.events.map(e => ({sequence: e.sequence, node: e.node, choice: e.choice, before: {...e.before}, after: {...e.after}})),
      });
    });
    const finished = played.filter(p => p.state.finished).length;
    const graph = projectCausalGraph(played, locale);
    seasons.push({
      attemptId: attempt.attemptId, role: attempt.role, chaptersFinished: finished,
      monthsCompleted: Math.floor(finished / CHAPTERS_PER_MONTH),
      currentMonth: Math.min(12, Math.floor(Math.max(0, played.length - 1) / CHAPTERS_PER_MONTH) + 1),
      crossChapterConsequences: graph.edges.filter(e => e.crossChapter).length,
      lessons: played.at(-1)?.worldAfter.lessons.length ?? 0,
    });
  }
  return {basis: 'simulation' as const, attempts, seasons};
}
