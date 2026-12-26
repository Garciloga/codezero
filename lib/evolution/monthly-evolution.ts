import type {CompetencyEvidence, CompetencyKey} from '../competency-matrix.ts';
import type {CompetencyEvolution} from '../detroid/competency-evolution.ts';

/**
 * Garciloga Evolution · Frente 6 (Mi evolución mensual).
 * Pure projection over the CANONICAL competency evolution (lib/detroid/competency-evolution.ts)
 * and the same evidence the canonical reader returned. It stores nothing, scores nothing and
 * never computes percentages: every figure is a count of recorded evidence or a level change
 * the canonical matrix already produced. Owner-private; sharing is out of scope here.
 */
export const MONTHLY_EVOLUTION_CONTRACT_VERSION = 1 as const;
export type MonthlyEvolutionMonth = {
  month: string; evidenceCount: number; independentCount: number; reviewedCount: number;
  competencies: CompetencyKey[];
  levelChanges: {key: CompetencyKey; from: number; to: number; direction: 'up' | 'down'}[];
  status: 'empty' | 'activity' | 'progress';
};
export type MonthlyEvolution = {
  contractVersion: typeof MONTHLY_EVOLUTION_CONTRACT_VERSION;
  visibility: 'owner_private';
  months: MonthlyEvolutionMonth[];
  year: {evidenceCount: number; activeMonths: number; levelUps: number; competencies: CompetencyKey[]};
  /** Lowest current level among competencies (ties: no evidence first, catalog order). Null when no series. */
  nextFocus: {key: CompetencyKey; level: number} | null;
  guarantees: {measuredOnly: true; percentages: false; forecasts: false; shared: false};
};

export function evolutionMonthlyEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_MONTHLY === '1';
}
const monthOf = (iso: string) => iso.slice(0, 7);

export function monthlyEvolution(evolution: CompetencyEvolution, evidence: readonly CompetencyEvidence[]): MonthlyEvolution {
  if (!evolution || evolution.kind !== 'competency_level_evolution') throw new Error('INVALID_MONTHLY_EVOLUTION');
  const months = evolution.checkpoints.map(monthOf);
  const set = new Set(months);
  const byMonth = new Map(months.map(m => [m, [] as CompetencyEvidence[]]));
  for (const e of evidence) { const m = monthOf(e.observed_at); if (set.has(m)) byMonth.get(m)!.push(e); }
  const out = months.map((month): MonthlyEvolutionMonth => {
    const items = byMonth.get(month)!;
    const competencies = evolution.series.map(s => s.key).filter(k => items.some(e => Object.hasOwn(e.competency_scores ?? {}, k)));
    const levelChanges = evolution.series.flatMap(s => s.changes.filter(c => monthOf(c.at) === month)
      .map(c => ({key: s.key, from: c.from, to: c.to, direction: c.direction})));
    return {month, evidenceCount: items.length,
      independentCount: items.filter(e => e.assistance === 'independent').length,
      reviewedCount: items.filter(e => e.review_source === 'manager' || e.review_source === 'admin').length,
      competencies, levelChanges,
      status: levelChanges.some(c => c.direction === 'up') ? 'progress' : items.length ? 'activity' : 'empty'};
  });
  const last = (s: CompetencyEvolution['series'][number]) => s.points.at(-1);
  const ranked = evolution.series.filter(s => last(s)).map((s, i) => ({key: s.key, level: last(s)!.level, none: s.status === 'no_evidence', i}))
    .sort((a, b) => a.level - b.level || Number(b.none) - Number(a.none) || a.i - b.i);
  return {contractVersion: MONTHLY_EVOLUTION_CONTRACT_VERSION, visibility: 'owner_private', months: out,
    year: {evidenceCount: out.reduce((n, m) => n + m.evidenceCount, 0), activeMonths: out.filter(m => m.evidenceCount).length,
      levelUps: out.reduce((n, m) => n + m.levelChanges.filter(c => c.direction === 'up').length, 0),
      competencies: evolution.series.map(s => s.key).filter(k => out.some(m => m.competencies.includes(k)))},
    nextFocus: ranked[0] ? {key: ranked[0].key, level: ranked[0].level} : null,
    guarantees: {measuredOnly: true, percentages: false, forecasts: false, shared: false}};
}

/** Last `count` months ending at `now`, as YYYY-MM (bounded by the canonical 24-checkpoint limit). */
export function trailingMonths(now: Date, count = 12): {fromMonth: string; toMonth: string} {
  const n = Math.min(Math.max(1, Math.trunc(count)), 24);
  const fmt = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;
  const y = now.getUTCFullYear(), m = now.getUTCMonth();
  const start = new Date(Date.UTC(y, m - (n - 1), 1));
  return {fromMonth: fmt(start.getUTCFullYear(), start.getUTCMonth()), toMonth: fmt(y, m)};
}
