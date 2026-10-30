import {COMPETENCIES, competencyProfile, type CompetencyEvidence, type CompetencyKey, type JobProfile} from '../competency-matrix.ts';
import {isValidated} from '../validated-evidence.ts';
import {aggregateLearningImpact} from './skillproof/learning-impact.ts';

/**
 * Garciloga Evolution · Frente 4 (Centro de impacto) and Frente 2 (Talent Map Simulator).
 * Pure aggregation over data the caller already read with the user's session (RLS) after the
 * existing organizationView role check. Outputs are AGGREGATES only: no names, no user ids.
 *  - Real indicators use only human-validated evidence (existing isValidated rule) and the
 *    canonical competencyProfile. Prisma simulations never enter here.
 *  - Any group smaller than MIN_GROUP is suppressed (null) to prevent indirect identification.
 *  - Simulator scenarios are a separate, never-persisted projection with explicit assumptions.
 */
export const IMPACT_CONTRACT_VERSION = 1 as const;
export const MIN_GROUP = 5;
const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
function fail(code: string): never { throw new Error(code); }

/** `groups` (e.g. several team names) overrides `group` (e.g. position) for the heat map; a person may be in several. */
export type ImpactPerson = {user_id: string; group: string | null; groups?: string[]; profile: JobProfile | null};
export type CoverageCell = {key: CompetencyKey; expectedPeople: number; meeting: number} | {key: CompetencyKey; suppressed: true};
export type GroupRow = {group: string; size: number | null; cells: CoverageCell[]};
export type MonthStat = {month: string; validatedEvidence: number; activePeople: number | null};
export type ImpactCenter = {
  contractVersion: typeof IMPACT_CONTRACT_VERSION; kind: 'organization_impact'; source: 'validated_evidence';
  population: number; suppressed: boolean; readAt: string;
  coverage: CoverageCell[]; groups: GroupRow[]; months: MonthStat[];
  comparison: {current: MonthStat; previous: MonthStat} | null;
  supportAreas: CompetencyKey[];
  /** Paired before/after of validated scores (PR #293 aggregateLearningImpact): points, never ROI or causality. */
  beforeAfter: {pairedParticipants: number; baselineMean: number; followupMean: number; differencePoints: number} | {suppressed: true};
  guarantees: {aggregatesOnly: true; minGroup: typeof MIN_GROUP; simulated: false; productivity: false};
};

/** Who a leader may see: transitive reports of the viewer plus members of the viewer's teams. */
export function leaderScope(viewer: string, members: readonly {user_id: string; reports_to: string | null}[], teamMates: readonly string[]): Set<string> {
  const children = new Map<string, string[]>();
  for (const m of members) if (m.reports_to) children.set(m.reports_to, [...(children.get(m.reports_to) ?? []), m.user_id]);
  const out = new Set<string>(teamMates), queue = [viewer], seen = new Set([viewer]);
  while (queue.length) for (const c of children.get(queue.shift()!) ?? []) if (!seen.has(c)) { seen.add(c); out.add(c); queue.push(c); }
  out.delete(viewer);
  return out;
}

function coverageFor(people: readonly ImpactPerson[], byUser: Map<string, CompetencyEvidence[]>, at: Date): CoverageCell[] {
  if (people.length < MIN_GROUP) return KEYS.map(key => ({key, suppressed: true as const}));
  const tallies = new Map(KEYS.map(k => [k, {expectedPeople: 0, meeting: 0}]));
  for (const p of people) {
    if (!p.profile) continue;
    const s = competencyProfile(byUser.get(p.user_id) ?? [], p.profile, at);
    for (const c of s.competencies) {
      if (c.expected === null) continue;
      const t = tallies.get(c.key)!; t.expectedPeople++;
      if (c.level >= c.expected) t.meeting++;
    }
  }
  return KEYS.map(key => ({key, ...tallies.get(key)!}));
}

export function impactCenter(input: {people: readonly ImpactPerson[]; evidence: readonly CompetencyEvidence[]; fromMonth: string; toMonth: string; now?: Date}): ImpactCenter {
  const now = input.now ?? new Date();
  if (!MONTH.test(input.fromMonth) || !MONTH.test(input.toMonth) || input.fromMonth > input.toMonth) fail('INVALID_IMPACT_RANGE');
  const ids = new Set(input.people.map(p => p.user_id));
  if (ids.size !== input.people.length) fail('INVALID_IMPACT_PEOPLE');
  // Only validated evidence of people in scope; anything else is dropped before aggregation.
  const validated = input.evidence.filter(e => ids.has(e.user_id) && isValidated(e));
  const byUser = new Map<string, CompetencyEvidence[]>();
  for (const e of validated) byUser.set(e.user_id, [...(byUser.get(e.user_id) ?? []), e]);
  const suppressed = input.people.length < MIN_GROUP;
  const coverage = coverageFor(input.people, byUser, now);
  const groupsOf = (p: ImpactPerson) => p.groups ?? (p.group ? [p.group] : []);
  const groupNames = [...new Set(input.people.flatMap(groupsOf))].sort();
  const groups = suppressed ? [] : groupNames.map(group => {
    const members = input.people.filter(p => groupsOf(p).includes(group));
    return {group, size: members.length >= MIN_GROUP ? members.length : null, cells: coverageFor(members, byUser, now)};
  });
  const months: MonthStat[] = [];
  for (let [y, m] = input.fromMonth.split('-').map(Number); ; ) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    const inMonth = validated.filter(e => e.observed_at.slice(0, 7) === month);
    const active = new Set(inMonth.map(e => e.user_id)).size;
    months.push({month, validatedEvidence: suppressed ? 0 : inMonth.length, activePeople: suppressed || active < MIN_GROUP ? null : active});
    if (month === input.toMonth || months.length >= 24) break;
    m++; if (m === 13) { m = 1; y++; }
  }
  const ratio = (c: CoverageCell) => 'suppressed' in c || !c.expectedPeople ? Infinity : c.meeting / c.expectedPeople;
  const supportAreas = suppressed ? [] : coverage.filter(c => ratio(c) < 0.5).sort((a, b) => ratio(a) - ratio(b)).slice(0, 3).map(c => c.key);
  return {contractVersion: IMPACT_CONTRACT_VERSION, kind: 'organization_impact', source: 'validated_evidence', population: input.people.length,
    suppressed, readAt: now.toISOString(), coverage, groups, months,
    comparison: months.length >= 2 ? {current: months.at(-1)!, previous: months.at(-2)!} : null, supportAreas,
    beforeAfter: suppressed ? {suppressed: true} : beforeAfter(input.people, byUser, now),
    guarantees: {aggregatesOnly: true, minGroup: MIN_GROUP, simulated: false, productivity: false}};
}

const DAY = 86_400_000;
/**
 * Baseline = mean validated score (0–4 scaled to 0–100) observed 90–180 days ago; follow-up = last 90 days.
 * Only people with validated evidence in BOTH windows count; fewer than MIN_GROUP pairs → suppressed.
 */
export function beforeAfter(people: readonly ImpactPerson[], byUser: Map<string, CompetencyEvidence[]>, now: Date): ImpactCenter['beforeAfter'] {
  const mean = (rows: CompetencyEvidence[]) => {
    const scores = rows.flatMap(e => Object.values(e.competency_scores ?? {}).filter((v): v is number => typeof v === 'number' && v >= 0 && v <= 4));
    return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length * 25 : null;
  };
  const t = now.getTime();
  const observations = people.map(p => {
    const rows = byUser.get(p.user_id) ?? [];
    const age = (e: CompetencyEvidence) => t - Date.parse(e.observed_at);
    const base = mean(rows.filter(e => age(e) >= 90 * DAY && age(e) < 180 * DAY)), follow = mean(rows.filter(e => age(e) >= 0 && age(e) < 90 * DAY));
    return {organizationId: 'scope', cohortId: 'scope', userId: p.user_id.replace(/[^A-Za-z0-9:_-]/g, '') || 'x',
      baselineScore: base, followupScore: follow, baselineVerified: base !== null, followupVerified: follow !== null};
  });
  const r = aggregateLearningImpact({organizationId: 'scope', cohortId: 'scope', observations});
  if (!r.ok) return {suppressed: true};
  return {pairedParticipants: r.value.pairedParticipants, baselineMean: r.value.baselineMean, followupMean: r.value.followupMean, differencePoints: r.value.differencePercentagePoints};
}

/** CSV of aggregates only (no names or ids). Cells starting with formula characters are neutralized. */
export function impactCsv(view: ImpactCenter, label: (k: CompetencyKey) => string, headers: {competency: string; expected: string; meeting: string; suppressed: string}): string {
  const safe = (v: string | number) => { const s = String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
  const q = (v: string | number) => '"' + safe(v).replace(/"/g, '""') + '"';
  const rows = [[headers.competency, headers.expected, headers.meeting], ...view.coverage.map(c => 'suppressed' in c
    ? [label(c.key), headers.suppressed, headers.suppressed] : [label(c.key), c.expectedPeople, c.meeting])];
  return rows.map(r => r.map(q).join(',')).join('\n') + '\n';
}

// ---------------- Talent Map Simulator (Frente 2) ----------------
/** Scenario export: aggregates only, labelled as a projection, formula-safe. */
export function scenarioCsv(view: ImpactCenter, scenarios: readonly TalentScenario[], label: (k: CompetencyKey) => string,
  h: {competency: string; baseline: string; projected: string; expected: string; note: string}): string {
  const safe = (v: string | number) => { const s = String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
  const q = (v: string | number) => '"' + safe(v).replace(/"/g, '""') + '"';
  const rows: (string | number)[][] = [[h.note], [h.competency, h.expected, h.baseline, ...scenarios.map(s => s.label + ' · ' + h.projected)]];
  for (const c of scenarios[0]?.cells ?? []) rows.push([label(c.key), c.expectedPeople, c.baseline, ...scenarios.map(s => s.cells.find(x => x.key === c.key)!.projected)]);
  return view.suppressed ? '' : rows.map(r => r.map(q).join(',')).join('\n') + '\n';
}
export type Intervention = {key: CompetencyKey; people: number};
export type SimulatedCell = {key: CompetencyKey; baseline: number; projected: number; expectedPeople: number; added: number};
export type TalentScenario = {
  kind: 'talent_projection'; simulated: true; label: string;
  cells: SimulatedCell[];
  assumptions: ('completion_full' | 'reaches_expected' | 'no_attrition' | 'no_new_hires' | 'evidence_validated_later')[];
};
export function parseInterventions(raw: unknown): Intervention[] {
  if (typeof raw !== 'string' || raw.length > 400) return [];
  const out: Intervention[] = [];
  for (const part of raw.split(',').slice(0, KEYS.length)) {
    const [k, n] = part.split(':');
    const people = Number(n);
    if (KEYS.includes(k as CompetencyKey) && Number.isSafeInteger(people) && people > 0 && people <= 10000 && !out.some(o => o.key === k))
      out.push({key: k as CompetencyKey, people});
  }
  return out;
}
/**
 * "What if we train N people in competency K?" Only people currently BELOW the expected level
 * can be added, so the projection never exceeds the population that expects that competency.
 * Explicitly a hypothesis; it never changes real data.
 */
export function simulateTalent(view: ImpactCenter, interventions: readonly Intervention[], label: string): TalentScenario | null {
  if (view.suppressed) return null;
  const cells = view.coverage.map((c): SimulatedCell => {
    if ('suppressed' in c) fail('SUPPRESSED_COVERAGE');
    const want = interventions.find(i => i.key === c.key)?.people ?? 0;
    const added = Math.min(want, c.expectedPeople - c.meeting);
    return {key: c.key, baseline: c.meeting, projected: c.meeting + added, expectedPeople: c.expectedPeople, added};
  });
  return {kind: 'talent_projection', simulated: true, label: label.slice(0, 60), cells,
    assumptions: ['completion_full', 'reaches_expected', 'no_attrition', 'no_new_hires', 'evidence_validated_later']};
}
export function impactCenterEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_IMPACT === '1';
}
