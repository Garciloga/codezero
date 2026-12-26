import {COMPETENCIES, competencyProfile, LEVEL_LABELS, type CompetencyEvidence, type CompetencyKey, type JobProfile} from '../competency-matrix.ts';

/**
 * Longitudinal evolution of the CANONICAL competency levels for one person, in one context.
 * Each checkpoint re-runs the existing competencyProfile "as of" that instant (the matrix
 * already ignores evidence observed after `now`), so a point in the series is exactly what the
 * system would have shown on that day. No second matrix, no new scoring.
 *
 * Complements lib/assessment-90day-comparison.ts (a two-point delta of reviewed averages);
 * this is a series of levels with provenance. Descriptive only: no forecast, no ranking,
 * no causal claim, no employment inference.
 */
export const COMPETENCY_EVOLUTION_CONTRACT_VERSION = 1 as const;
export type EvolutionScope = {userId: string; organizationId: string | null};
export type EvolutionPoint = {at: string; level: number; label: string; provisional: number; evidenceCount: number};
export type EvolutionChange = {
  at: string; from: number; to: number; direction: 'up' | 'down';
  /** Evidence ids observed in (previous checkpoint, this checkpoint] that carry this competency. */
  evidenceIds: string[];
};
export type CompetencyEvolutionSeries = {
  key: CompetencyKey; name: string; points: EvolutionPoint[]; changes: EvolutionChange[];
  status: 'no_evidence' | 'stable' | 'changed';
};
export type CompetencyEvolution = {
  contractVersion: typeof COMPETENCY_EVOLUTION_CONTRACT_VERSION;
  kind: 'competency_level_evolution';
  visibility: 'owner_private';
  context: {kind: 'individual'} | {kind: 'organization'; id: string};
  checkpoints: string[];
  series: CompetencyEvolutionSeries[];
  guarantees: {descriptive: true; forecasts: false; ranksPeople: false; causalClaims: false; employmentInference: false};
};

const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_CHECKPOINTS = 24, MAX_EVIDENCE = 5000;
function fail(code: string): never { throw new Error(code); }
/** Last instant of each month from `from` to `to` inclusive, capped at `now`. */
function monthEnds(from: string, to: string, now: Date): Date[] {
  if (!MONTH.test(from) || !MONTH.test(to) || from > to) fail('INVALID_EVOLUTION_RANGE');
  const out: Date[] = [];
  let [y, m] = from.split('-').map(Number);
  for (;;) {
    if (Date.UTC(y, m - 1, 1) > now.getTime()) fail('INVALID_EVOLUTION_RANGE'); // month not started yet
    const end = new Date(Date.UTC(y, m, 1) - 1); // last ms of month (y, m)
    out.push(end.getTime() > now.getTime() ? new Date(now) : end);
    if (`${y}-${String(m).padStart(2, '0')}` === to) break;
    m++; if (m === 13) { m = 1; y++; }
    if (out.length > MAX_CHECKPOINTS) fail('INVALID_EVOLUTION_RANGE');
  }
  return out;
}

export function competencyEvolution(input: {
  scope: EvolutionScope; evidence: readonly CompetencyEvidence[]; profile: JobProfile | null;
  fromMonth: string; toMonth: string; now?: Date;
}): CompetencyEvolution {
  const now = input.now ?? new Date();
  const {scope, evidence} = input;
  if (!scope || !UUID.test(scope.userId) || (scope.organizationId !== null && !UUID.test(scope.organizationId)))
    fail('INVALID_EVOLUTION_SCOPE');
  if (!Array.isArray(evidence) || evidence.length > MAX_EVIDENCE) fail('INVALID_EVOLUTION_EVIDENCE');
  // Fail closed on any record from another person or another context (never filter silently).
  const ids = new Set<string>();
  for (const e of evidence) {
    if (!e || typeof e.id !== 'string' || ids.has(e.id) || e.user_id !== scope.userId ||
      e.organization_id !== scope.organizationId || !Number.isFinite(Date.parse(e.observed_at))) fail('INVALID_EVOLUTION_EVIDENCE');
    ids.add(e.id);
  }
  const checkpoints = monthEnds(input.fromMonth, input.toMonth, now);
  const snapshots = checkpoints.map(at => competencyProfile([...evidence], input.profile, at));

  const series = KEYS.map((key): CompetencyEvolutionSeries => {
    const points = snapshots.map((snap, i): EvolutionPoint => {
      const c = snap.competencies.find(x => x.key === key)!;
      return {at: checkpoints[i].toISOString(), level: c.level, label: LEVEL_LABELS[c.level], provisional: c.provisional, evidenceCount: c.count};
    });
    const changes: EvolutionChange[] = [];
    for (let i = 1; i < points.length; i++) {
      if (points[i].level === points[i - 1].level) continue;
      const lo = checkpoints[i - 1].getTime(), hi = checkpoints[i].getTime();
      const evidenceIds = evidence.filter(e => {
        const t = Date.parse(e.observed_at);
        return t > lo && t <= hi && Object.hasOwn(e.competency_scores ?? {}, key);
      }).map(e => e.id).sort();
      changes.push({at: points[i].at, from: points[i - 1].level, to: points[i].level,
        direction: points[i].level > points[i - 1].level ? 'up' : 'down', evidenceIds});
    }
    const status = points.every(p => p.evidenceCount === 0) ? 'no_evidence' : changes.length ? 'changed' : 'stable';
    return {key, name: COMPETENCIES[key], points, changes, status};
  });
  return {contractVersion: COMPETENCY_EVOLUTION_CONTRACT_VERSION, kind: 'competency_level_evolution', visibility: 'owner_private',
    context: scope.organizationId === null ? {kind: 'individual'} : {kind: 'organization', id: scope.organizationId},
    checkpoints: checkpoints.map(d => d.toISOString()), series,
    guarantees: {descriptive: true, forecasts: false, ranksPeople: false, causalClaims: false, employmentInference: false}};
}
