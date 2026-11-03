/**
 * Frente 1 · progreso de temporadas de 36 capítulos (DRAFT, OFF).
 *
 * Equivalente a personalPositionProgress / aggregatePositionProgress de
 * position-trees.ts, pero sobre el arco completo de f1SeasonArc (6 base + 30).
 * No modifica position-trees.ts. Mismas garantías: simulación ficticia, no es
 * desempeño laboral ni evidencia de competencia; el agregado suprime grupos
 * pequeños y rechaza mezclar organizaciones. El llamador DEBE autorizar el
 * alcance (organización y membresía) en el servidor antes de invocarlas.
 */
import type {ReplayedChapter} from '../../narrative/season-runtime.ts';
import {projectCausalGraph} from '../../causal-graph.ts';
import {POSITION_TREE_MIN_AGGREGATE} from '../../position-trees.ts';
import {F1_POSITIONS, f1SeasonArc, type F1Position} from './index.ts';

const triangular = (n: number) => n * (n + 1) / 2;

/** Proyección individual privada, recalculada desde la repetición del servidor. */
export function f1PersonalProgress(position: F1Position, played: readonly ReplayedChapter[]) {
  const arc = f1SeasonArc(position);
  if (played.length > arc.length || played.some((p, i) => p.chapter.key !== arc[i].key)) throw new Error('INVALID_POSITION_HISTORY');
  const finished = played.filter(p => p.state.finished).length;
  const decisions = played.reduce((n, p) => n + p.state.events.length, 0);
  // Recuperaciones: reparar en el arco base (recovery/repair) o cumplir un compromiso F1 (legacy/honor).
  const recovered = played.reduce((n, p) => n + p.state.events.filter(e =>
    (e.node === 'recovery' && e.choice === 'repair') || (e.node === 'legacy' && e.choice === 'honor')).length, 0);
  const legacyFaced = played.reduce((n, p) => n + p.state.events.filter(e => e.node === 'legacy').length, 0);
  const graph = projectCausalGraph(played);
  const flags = played.at(-1)?.worldAfter.flags ?? [];
  return {position, totalStages: arc.length, stagesFinished: finished,
    completionPercent: Math.round(finished / arc.length * 100),
    weightedExposurePercent: Math.round(played.reduce((n, p, i) => n + (p.state.finished ? i + 1 : 0), 0) / triangular(arc.length) * 100),
    monthsCompleted: Math.floor(finished / 3),
    decisions, recovered, legacyFaced,
    historicalLinks: graph.edges.filter(e => e.kind === 'carry' && e.crossChapter).length,
    unresolvedCount: flags.filter(f => f.startsWith(position + '_debt_') || (f.startsWith(position + '_f1_') && f !== position + '_f1_strain')).length,
    pendingHooks: played.at(-1)?.worldAfter.hooks.length ?? 0,
    basis: 'fictional_simulation' as const, notJobPerformance: true, notCompetencyEvidence: true};
}

export type ScopedF1Progress = ReturnType<typeof f1PersonalProgress> & {organizationId: string};

/** Para líderes/admin: sin texto de elecciones, eventos crudos, rankings ni ids. */
export function f1AggregateProgress(organizationId: string, scoped: readonly ScopedF1Progress[]) {
  if (!organizationId || scoped.length > 10000 || scoped.some(r => r.organizationId !== organizationId)) throw new Error('INVALID_ANALYTICS_SCOPE');
  return F1_POSITIONS.flatMap(position => {
    const group = scoped.filter(r => r.position === position);
    if (group.length < POSITION_TREE_MIN_AGGREGATE) return [];
    const stages = f1SeasonArc(position).length;
    const average = (fn: (x: ScopedF1Progress) => number) => Math.round(group.reduce((n, x) => n + fn(x), 0) / group.length);
    return [{position, participants: group.length, averageCompletion: average(x => x.completionPercent),
      stagesCompleted: group.reduce((n, x) => n + x.stagesFinished, 0), possibleStages: group.length * stages,
      averageDecisionCount: average(x => x.decisions), averageRecovered: average(x => x.recovered),
      basis: 'fictional_simulation' as const, comparisonIsNotRanking: true, notJobPerformance: true}];
  });
}
