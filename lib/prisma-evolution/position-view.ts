/**
 * Prisma · individual position-tree projection (Phase 4, OFF).
 * Pure and owner-only: callers pass the viewer's OWN replayed attempt.
 * Locked stages expose only their level name — never titles, nodes or choices.
 * Simulated indicators are labelled as such; they are not job performance.
 */
import type {CareerPositionKey} from '../career-guidance.ts';
import type {ReplayedChapter} from './narrative/season-runtime.ts';
import {DIFFICULTY_LEVELS,positionProfile,type DifficultyLevel} from './position-profiles.ts';
import {POSITION_TREE_STAGES,personalPositionProgress,positionArc,traceLongShadow} from './position-trees.ts';
import {consequenceLedger} from './position-history.ts';

const text = (t: unknown) => (t && typeof t === 'object' ? (t as Record<string, string>)['es-MX'] : '') ?? '';
/** Shortcut choices in the authored tree; used only to suggest practice areas. */
const SHORTCUTS = new Set(['accelerate','silence','trade','unowned']);

/** Six stages across twelve months: stage n closes month 2n. Never report beyond what was reached. */
export function reachedMonth(played: readonly ReplayedChapter[]) {
  return Math.max(1, Math.min(12, played.filter(p => p.state.finished).length * 2));
}
export type StageStatus = 'completed' | 'current' | 'locked';

export function positionTreeView(position: CareerPositionKey, played: readonly ReplayedChapter[], currentMonth: number) {
  if (!Number.isInteger(currentMonth) || currentMonth < 1 || currentMonth > 12) throw new Error('INVALID_MONTH');
  currentMonth = Math.min(currentMonth, reachedMonth(played));
  const arc = positionArc(position), profile = positionProfile(position);
  const progress = personalPositionProgress(position, played);
  const finished = played.filter(p => p.state.finished).length;
  const stages = arc.map((ch, i) => {
    const level = DIFFICULTY_LEVELS[(i + 1) as DifficultyLevel].name;
    const status: StageStatus = i < finished ? 'completed' : i === finished ? 'current' : 'locked';
    if (status === 'locked') return {order: i + 1, level, status};
    const run = played[i];
    const decisions = (run?.state.events ?? []).map(e => {
      const choice = ch.nodes.find(n => n.id === e.node)?.choices.find(c => c.id === e.choice);
      return {sequence: e.sequence, node: e.node, label: text(choice?.label), confidence: e.confidence, assistance: e.assistance};
    });
    return {order: i + 1, level, status, title: text(ch.title), decisions};
  });
  const ledger = consequenceLedger(played, currentMonth);
  const shortcutCount = new Map<number, number>();
  played.forEach((r, i) => shortcutCount.set(i, r.state.events.filter(e => SHORTCUTS.has(e.choice)).length));
  const practice = profile.rubric.filter((_, i) => [...shortcutCount.entries()].some(([stage, n]) => n > 0 && stage % 3 === i));
  const metrics = played.at(-1)?.state.metrics ?? {};
  return {
    position, company: profile.company, month: currentMonth, totalStages: POSITION_TREE_STAGES, stages,
    progress: {completionPercent: progress.completionPercent, stagesFinished: progress.stagesFinished,
      levelsExperienced: stages.filter(s => s.status === 'completed').map(s => s.level)},
    consequences: {totals: ledger.totals, pendingVisible: ledger.pendingVisible,
      recovered: ledger.entries.filter(e => e.kind === 'recovered').map(e => ({chapter: e.chapter, detail: e.detail}))},
    historicalLinks: progress.historicalLinks,
    longShadow: traceLongShadow(position, played, currentMonth),
    roleIndicator: {key: Object.keys(arc[0].initial).at(-1) ?? '', label: profile.kpis[0]},
    simulatedIndicators: Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, Math.round(v)])),
    practiceAreas: practice,
    basis: 'fictional_simulation' as const, notJobPerformance: true, notCompetencyEvidence: true,
  };
}
export type PositionTreeView = ReturnType<typeof positionTreeView>;
