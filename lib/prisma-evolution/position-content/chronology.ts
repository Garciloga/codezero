/**
 * Read-only retrospective of a participant's OWN replayed position season.
 *
 * Input MUST come from server-side, owner-authorised replaySeason(), never from
 * client-submitted metrics or a team-manager endpoint. There is deliberately no
 * network route or persistence write here. Only visited, finished chapters
 * contribute their titles, choices and causal relationships; all future
 * chapters remain private.
 */
import type {CareerPositionKey} from '../../career-guidance.ts';
import {projectCausalGraph} from '../causal-graph.ts';
import {text} from '../narrative/compiler.ts';
import type {ReplayedChapter} from '../narrative/season-runtime.ts';
import type {Locale} from '../narrative/types.ts';
import {positionSeason, POSITION_SEASON_CHAPTERS, POSITION_SEASON_MONTHS, POSITION_CHAPTERS_PER_MONTH} from './registry.ts';

export function positionChronology(
  position: CareerPositionKey,
  played: readonly ReplayedChapter[],
  locale: Locale = 'es-MX',
) {
  const chapters = positionSeason(position);
  if (played.length > chapters.length ||
    played.some((row, i) => row.chapter.key !== chapters[i].key ||
      row.chapter.order !== i + 1 ||
      (!row.state.finished && i < played.length - 1))) {
    throw new Error('INVALID_POSITION_HISTORY');
  }

  const finished = played.filter(row => row.state.finished);
  const graph = projectCausalGraph(finished, locale);
  const monthRows = Array.from({length: POSITION_SEASON_MONTHS}, (_, i) => {
    const month = i + 1;
    const rows = finished.filter(p => Math.ceil(p.chapter.order / POSITION_CHAPTERS_PER_MONTH) === month);
    const last = rows.at(-1);
    return {
      month,
      chaptersCompleted: rows.length,
      monthCompleted: rows.length === POSITION_CHAPTERS_PER_MONTH,
      decisions: rows.reduce((n, p) => n + p.state.events.length, 0),
      recovered: rows.reduce((n, p) => n + p.state.events.filter(e =>
        p.chapter.nodes.some(node => node.id === e.node && node.kind === 'recovery')).length, 0),
      // Fictional metrics of the scenario, not a person's competency score.
      simulationMetrics: last ? {...last.state.metrics} : null,
      pendingConsequenceCount: last ? last.worldAfter.hooks.length : null,
      chapters: rows.map(p => ({
        key: p.chapter.key,
        order: p.chapter.order,
        title: text(p.chapter.title, locale),
        decisions: p.state.events.map(event => {
          const scene = p.compiled.scenario.nodes.find(n => n.id === event.node);
          const selected = scene?.choices.find(c => c.id === event.choice);
          return {
            node: event.node,
            title: scene?.title ?? event.node,
            choice: selected?.label ?? event.choice,
            triggeredConsequences: event.triggered.length,
          };
        }),
      })),
    };
  });
  const nodeStage = new Map(graph.nodes.map(node => [node.id, node.stage]));
  const connections = graph.edges.filter(e => e.kind === 'carry' && e.crossChapter)
    .map(edge => ({
      fromChapter: nodeStage.get(edge.from) ?? 0,
      toChapter: nodeStage.get(edge.to) ?? 0,
      basis: edge.basis ?? 'condition',
      from: edge.from, to: edge.to,
    }));

  return {
    position,
    chaptersTotal: POSITION_SEASON_CHAPTERS,
    chaptersCompleted: finished.length,
    completionPercent: Math.round(finished.length / POSITION_SEASON_CHAPTERS * 100),
    months: monthRows,
    historicalConnections: connections,
    decisions: graph.nodes.length,
    finishedSeason: finished.length === POSITION_SEASON_CHAPTERS,
    // No certification, ranking, ability or real employment performance is inferred.
    basis: 'fictional_simulation' as const,
    notCompetencyEvidence: true,
    notJobPerformance: true,
  };
}

export type PositionChronology = ReturnType<typeof positionChronology>;

/** Factual year-end narrative, never a professional assessment. */
export function positionAnnualSummary(history: PositionChronology): readonly string[] {
  if (!history.finishedSeason) throw new Error('YEAR_INCOMPLETE');
  const first = history.months[0], last = history.months[11];
  const recovered = history.months.reduce((n, month) => n + month.recovered, 0);
  const pending = last.pendingConsequenceCount ?? 0;
  return [
    'Completaste los 36 capítulos de la simulación de ' + history.position + ' durante 12 meses.',
    'En el primer mes registraste ' + first.decisions + ' decisiones; en el mes 12 registraste ' + last.decisions + '. Esto describe actividad, no nivel de competencia.',
    'El historial muestra ' + history.historicalConnections.length + ' conexiones causales observadas entre capítulos.',
    'Visitaste ' + recovered + ' rutas de recuperación a lo largo de la trayectoria; quedaron ' + pending + ' compromisos simulados pendientes al cierre.',
    'Revisa tus decisiones y sus consecuencias sin interpretarlas como desempeño laboral ni certificación.',
  ];
}
