/**
 * Prisma · Team Leader and administrator projections for position trees (Phase 5, OFF).
 *
 * Input rows come ONLY from prisma_position_progress_scope, which authorizes the
 * viewer (organization_access / owner-admin), keeps the org boundary and returns
 * attempts the member explicitly shared with that organization, with reasons
 * stripped in SQL. These projections never output reasons, choice ids/labels,
 * raw events or rankings. Groups below the threshold are suppressed.
 */
import type {CareerPositionKey} from '../career-guidance.ts';
import type {SeasonAttempt} from './narrative/season-runtime.ts';
import {POSITION_TREE_MIN_AGGREGATE,POSITION_TREE_STAGES,POSITION_TREE_KEYS,personalPositionProgress,positionArc} from './position-trees.ts';
import {positionOfAttempt,replayPosition} from './position-history.ts';
import {positionProfile} from './position-profiles.ts';

export type ScopedRow = Readonly<{
  organizationId: string; userId: string; displayName: string; teamIds: readonly string[];
  attempt: SeasonAttempt; updatedAt: string;
}>;
const REDACTED = 'redactado-por-alcance';
const SHORTCUTS = new Set(['accelerate','silence','trade','unowned']);

/** Replays a shared attempt with reasons replaced; reasons never leave the database anyway. */
function summarize(row: ScopedRow, arcFor: (p: CareerPositionKey) => ReturnType<typeof positionArc>) {
  const position = positionOfAttempt(row.attempt.attemptId);
  if (!position) return null;
  const attempt = {...row.attempt, runs: row.attempt.runs.map(r => ({...r, commands: r.commands.map(c => ({...c, reason: REDACTED}))}))};
  try {
    const played = replayPosition(position, attempt, arcFor(position));
    const p = personalPositionProgress(position, played);
    const shortcutStages = played.map((r, i) => r.state.events.some(e => SHORTCUTS.has(e.choice)) ? i : -1).filter(i => i >= 0);
    return {position, stagesFinished: p.stagesFinished, completionPercent: p.completionPercent, recovered: p.recovered, shortcutStages};
  } catch { return null; }
}

function check(org: string, rows: readonly ScopedRow[]) {
  if (!org || rows.length > 20000 || rows.some(r => r.organizationId !== org)) throw new Error('INVALID_ANALYTICS_SCOPE');
}

/** Team Leader: per-person formative progress (shared attempts only) plus coaching suggestions. */
export function teamPositionView(org: string, rows: readonly ScopedRow[], arcFor = positionArc) {
  check(org, rows);
  const people = new Map<string, {displayName: string; positions: {position: CareerPositionKey; stagesFinished: number; completionPercent: number}[]; practice: Set<string>}>();
  for (const row of rows) {
    const s = summarize(row, arcFor); if (!s) continue;
    const entry = people.get(row.userId) ?? {displayName: row.displayName, positions: [], practice: new Set<string>()};
    entry.positions.push({position: s.position, stagesFinished: s.stagesFinished, completionPercent: s.completionPercent});
    for (const st of s.shortcutStages) entry.practice.add(positionProfile(s.position).rubric[st % 3]);
    people.set(row.userId, entry);
  }
  // Alphabetical, never by score: this is coaching context, not a ranking.
  const members = [...people.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'))
    .map(m => ({displayName: m.displayName, positions: m.positions, coachingFocus: [...m.practice].sort()}));
  const byPosition = POSITION_TREE_KEYS.map(position => {
    const group = members.filter(m => m.positions.some(p => p.position === position));
    return {position, participants: group.length};
  }).filter(r => r.participants > 0);
  return {members, participationByPosition: byPosition, sharedOnly: true as const,
    basis: 'fictional_simulation' as const, comparisonIsNotRanking: true, notJobPerformance: true};
}

export type Grouping = 'position' | 'team' | 'period';
/** Administrator: aggregate only, suppressed below POSITION_TREE_MIN_AGGREGATE people. */
export function organizationPositionAnalytics(org: string, rows: readonly ScopedRow[], groupBy: Grouping, teams: readonly {id: string; name: string}[] = [], arcFor = positionArc) {
  check(org, rows);
  const summaries = rows.map(r => ({row: r, s: summarize(r, arcFor)})).filter(x => x.s) as {row: ScopedRow; s: NonNullable<ReturnType<typeof summarize>>}[];
  const keyOf = (x: typeof summaries[number]): string[] =>
    groupBy === 'position' ? [x.s.position] : groupBy === 'team' ? (x.row.teamIds.length ? [...x.row.teamIds] : ['unassigned']) : [x.row.updatedAt.slice(0, 7)];
  const groups = new Map<string, typeof summaries>();
  for (const x of summaries) for (const k of keyOf(x)) groups.set(k, [...(groups.get(k) ?? []), x]);
  let suppressed = 0;
  const out = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).flatMap(([key, g]) => {
    const people = new Set(g.map(x => x.row.userId)).size;
    if (people < POSITION_TREE_MIN_AGGREGATE) { suppressed++; return []; }
    const stages = g.reduce((n, x) => n + x.s.stagesFinished, 0), possible = g.length * POSITION_TREE_STAGES;
    const needs = new Map<string, number>();
    for (const x of g) for (const st of x.s.shortcutStages) { const c = positionProfile(x.s.position).rubric[st % 3]; needs.set(c, (needs.get(c) ?? 0) + 1); }
    return [{key, label: groupBy === 'team' ? teams.find(t => t.id === key)?.name ?? (key === 'unassigned' ? 'Sin equipo' : 'Equipo') : key,
      participants: people, attempts: g.length, stagesCompleted: stages, possibleStages: possible,
      coveragePercent: Math.round(stages / possible * 100),
      trainingNeeds: [...needs.entries()].filter(([, n]) => n >= POSITION_TREE_MIN_AGGREGATE).map(([c]) => c).sort()}];
  });
  return {groupBy, groups: out, suppressedGroups: suppressed, minimumGroup: POSITION_TREE_MIN_AGGREGATE,
    basis: 'fictional_simulation' as const, comparisonIsNotRanking: true, notJobPerformance: true};
}
