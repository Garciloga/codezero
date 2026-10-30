import {COMPETENCIES, competencyProfile, type CompetencyEvidence, type CompetencyKey, type JobProfile} from '../competency-matrix.ts';
import {canonicalCompetencyView} from './competency-view.ts';
import {competencyEvolution} from './competency-evolution.ts';

/**
 * Prisma Evolution F3 · multi-level competency analytics.
 * Pure projections over the CANONICAL matrix (competency-matrix → canonicalCompetencyView →
 * competencyEvolution). No second matrix and no new scoring.
 *
 * Invariants:
 *  - Simulation results (Prisma decisions/metrics) are never competency evidence nor job performance.
 *  - Four evidence states are kept distinct: no_evidence, pending_review, observed, validated.
 *  - Nothing here ranks people or supports hiring, dismissal or promotion decisions.
 *  - Aggregates below MIN_CELL are suppressed (primary + complementary) to prevent re-identification.
 *  - Inputs MUST already be authorized by the server (session, live membership, organization_access, RLS).
 */
export const ANALYTICS_CONTRACT_VERSION = 1 as const;
export const MIN_CELL = 5;
export const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
/** Competencies most dependent on joint work; highlighted, not weighted differently. */
export const TEAMWORK_CRITICAL: CompetencyKey[] = ['collaboration', 'communication', 'planning', 'prioritization'];
export const GUARANTEES = {simulationIsNotJobPerformance: true, ranksPeople: false, employmentDecisions: false, automaticClassification: false, reviewable: true} as const;

export type EvidenceState = 'no_evidence' | 'pending_review' | 'observed' | 'validated';
export const STATE_LABELS: Record<EvidenceState, string> = {
  no_evidence: 'Sin evidencia', pending_review: 'Pendiente de revisión', observed: 'Avance observado', validated: 'Validada',
};
type View = ReturnType<typeof canonicalCompetencyView>;
type ViewCompetency = View['competencies'][number];

/** Validated = level reached with manager/admin-reviewed evidence (matrix: level ≥3 needs human review). */
export function evidenceState(c: ViewCompetency): EvidenceState {
  if (c.validatedLevel !== null && c.validatedLevel >= 3 && c.lastReviewedAt !== null) return 'validated';
  if (c.validatedLevel !== null || c.provisionalLevel !== null) return 'observed';
  if (c.coverageState === 'pending_review') return 'pending_review';
  return 'no_evidence';
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export function monthsBack(now: Date, count: number): {from: string; to: string} {
  const to = now.toISOString().slice(0, 7);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1), 1));
  return {from: d.toISOString().slice(0, 7), to};
}
function fail(code: string): never { throw new Error(code); }

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */
export type PlanGoal = {key: CompetencyKey; target: number; baseline: number; activity?: string};
export type PlanRow = {id: string; userId: string; goals: PlanGoal[]; dueAt: string; state: string};
export type CatalogItem = {contentKey: string; title: string; kind: 'exercise' | 'deliverable' | 'project' | 'capstone'; competencies: string[]};
export type SimulationEvent = {sequence: number; node: string; choice: string; before: Record<string, number>; after: Record<string, number>};
export type SimulationAttempt = {id: string; scenarioId: string; title: string; finished: boolean; events: SimulationEvent[]};
export type NarrativeProgress = {chapters: {chapter: number; title: string; completed: boolean; unlocked: boolean}[]};
/** Owner's Prisma Evolution seasons (F4 bridge). Simulation only; never shown to team or organization views. */
export type SeasonProgress = {attemptId: string; role: string; chaptersFinished: number; monthsCompleted: number; currentMonth: number; crossChapterConsequences: number; lessons: number};
export type MemberInput = {userId: string; displayName: string; teamIds: string[]; evidence: CompetencyEvidence[]; profile: JobProfile | null; plans: PlanRow[]};

/* ------------------------------------------------------------------ */
/* Shared per-person projection                                        */
/* ------------------------------------------------------------------ */
function personSnapshot(m: {userId: string; evidence: CompetencyEvidence[]; profile: JobProfile | null}, org: string | null, now: Date, months: number) {
  const view = canonicalCompetencyView(m.evidence, {userId: m.userId, organizationId: org}, m.profile, now);
  const range = monthsBack(now, months);
  const evolution = competencyEvolution({scope: {userId: m.userId, organizationId: org}, evidence: m.evidence.filter(e => e.user_id === m.userId && e.organization_id === org),
    profile: m.profile, fromMonth: range.from, toMonth: range.to, now});
  const states = Object.fromEntries(view.competencies.map(c => [c.key, evidenceState(c)])) as Record<CompetencyKey, EvidenceState>;
  return {view, evolution, states};
}
function planProgress(plans: PlanRow[], view: View, now: Date) {
  return plans.map(p => ({id: p.id, dueAt: p.dueAt, state: p.state, overdue: Date.parse(p.dueAt) < now.getTime(),
    goals: p.goals.map(g => {
      const c = view.competencies.find(x => x.key === g.key);
      const level = c?.validatedLevel ?? null;
      const status = level === null ? 'no_evidence' as const : level >= g.target ? 'met' as const : 'in_progress' as const;
      return {key: g.key, name: COMPETENCIES[g.key], baseline: g.baseline, target: g.target, current: level, status};
    })}));
}

/* ------------------------------------------------------------------ */
/* MODULE 1 · Individual                                               */
/* ------------------------------------------------------------------ */
export function individualAnalytics(input: {
  userId: string; organizationId: string | null; evidence: CompetencyEvidence[]; profile: JobProfile | null;
  plans: PlanRow[]; catalog: CatalogItem[]; narrative: NarrativeProgress | null; attempts: SimulationAttempt[];
  seasons?: SeasonProgress[]; months?: number; now?: Date;
}) {
  const now = input.now ?? new Date(), months = input.months ?? 6;
  if (input.plans.some(p => p.userId !== input.userId)) fail('INVALID_ANALYTICS_SCOPE');
  const {view, evolution, states} = personSnapshot(input, input.organizationId, now, months);
  const summary = competencyProfile(input.evidence.filter(e => e.user_id === input.userId && e.organization_id === input.organizationId), input.profile, now);

  // 1 + 7 · Monthly evolution and period comparison (verified = level ≥3, which requires human review).
  const monthly = evolution.checkpoints.map((at, i) => ({
    month: at.slice(0, 7),
    verified: evolution.series.filter(s => s.points[i].level >= 3).length,
    withEvidence: evolution.series.filter(s => s.points[i].level >= 1).length,
    averageLevel: round(avg(evolution.series.filter(s => s.points[i].level >= 1).map(s => s.points[i].level))),
  }));
  const compare = (back: number) => {
    const n = monthly.length; if (n <= back) return null;
    const a = monthly[n - 1], b = monthly[n - 1 - back];
    return {from: b.month, to: a.month, verifiedDelta: a.verified - b.verified, withEvidenceDelta: a.withEvidence - b.withEvidence,
      changes: evolution.series.map(s => ({key: s.key, name: s.name, from: s.points[n - 1 - back].level, to: s.points[n - 1].level}))
        .filter(c => c.from !== c.to)};
  };

  // 10 · Competency map with evidence states.
  const map = view.competencies.map(c => ({key: c.key, name: c.name, state: states[c.key], validatedLevel: c.validatedLevel, provisionalLevel: c.provisionalLevel,
    expected: c.requiredLevel, evidenceCount: c.evidenceCount, lastReviewedAt: c.lastReviewedAt, sourceRefs: c.sourceRefs.slice(0, 20),
    teamworkCritical: TEAMWORK_CRITICAL.includes(c.key)}));

  // 6 · Strengths and opportunities, each explainable by its evidence.
  const strengths = summary.strengths.map(s => ({key: s.key, name: s.name, level: s.level,
    why: `Nivel ${s.level} con ${s.count} casos independientes; evidencia revisada por una persona.`, sourceRefs: s.evidence.slice(0, 5).map(e => e.id)}));
  const opportunities = map.filter(c => c.expected !== null && (c.validatedLevel ?? 0) < c.expected)
    .map(c => ({key: c.key, name: c.name, state: c.state, current: c.validatedLevel, expected: c.expected!,
      why: c.state === 'no_evidence' ? 'Aún no hay evidencia; no indica bajo desempeño.'
        : c.state === 'pending_review' ? 'Tienes evidencia esperando revisión humana.'
          : `Nivel actual ${c.validatedLevel ?? 0} frente a ${c.expected} esperado por tu puesto.`}))
    .sort((a, b) => (b.expected - (b.current ?? 0)) - (a.expected - (a.current ?? 0)) || a.name.localeCompare(b.name));

  // 8 · Recommendations from the real active catalog (suggestions, never assignments).
  const done = new Set(input.evidence.map(e => e.activity_key));
  type Recommendation = {competency: CompetencyKey; name: string; action: 'request_review' | 'practice'; activity: {key: string; title: string; kind: CatalogItem['kind']} | null; reason: string};
  const recommendations = opportunities.slice(0, 3).flatMap((o): Recommendation[] => {
    const preferred: CatalogItem['kind'][] = o.state === 'no_evidence' ? ['exercise', 'deliverable'] : o.state === 'observed' ? ['deliverable', 'project'] : ['deliverable'];
    const item = input.catalog.filter(i => i.competencies.includes(o.key) && !done.has(i.contentKey))
      .sort((a, b) => preferred.indexOf(a.kind) - preferred.indexOf(b.kind) || a.title.localeCompare(b.title))
      .find(i => preferred.includes(i.kind));
    if (o.state === 'pending_review') return [{competency: o.key, name: o.name, action: 'request_review', activity: null, reason: 'Solicita revisión de tu evidencia pendiente antes de practicar más.'}];
    return item ? [{competency: o.key, name: o.name, action: 'practice', activity: {key: item.contentKey, title: item.title, kind: item.kind}, reason: o.why}] : [];
  });

  // 3 + 5 · Simulation history (never competency evidence) and risk/recovery behaviour.
  const decisions = input.attempts.flatMap(a => a.events.map(e => ({attemptId: a.id, scenario: a.title, sequence: e.sequence, node: e.node, choice: e.choice,
    consequences: Object.keys(e.after).map(k => ({metric: k, delta: e.after[k] - (e.before[k] ?? 0)})).filter(c => c.delta !== 0)})));
  const riskRecovery = simulationRiskRecovery(input.attempts);

  // 4 · Argumentation quality: only human-reviewed rubric evidence from Prisma activities.
  const rubric = input.evidence.filter(e => e.user_id === input.userId && /^(detroid|cs-decision)/.test(e.activity_key) && (e.review_source === 'manager' || e.review_source === 'admin'))
    .sort((a, b) => b.observed_at.localeCompare(a.observed_at))
    .map(e => ({id: e.id, activity: e.activity_key, reviewedAt: e.observed_at, reviewer: e.review_source, scores: e.competency_scores, criticalErrors: e.critical_errors.length, feedback: e.feedback ?? null}));
  const rubricPending = input.evidence.some(e => /^(detroid|cs-decision)/.test(e.activity_key) && e.review_source === 'self');

  return {
    contractVersion: ANALYTICS_CONTRACT_VERSION, kind: 'prisma_individual_analytics' as const, visibility: 'owner_private' as const,
    readAt: now.toISOString(), organizationId: input.organizationId,
    stateCounts: countStates(Object.values(states)),
    monthly, comparison: {previousMonth: compare(1), threeMonths: compare(3)},
    narrative: input.narrative ? {completed: input.narrative.chapters.filter(c => c.completed).length, total: input.narrative.chapters.length, chapters: input.narrative.chapters} : null,
    seasons: {basis: 'simulation' as const, items: (input.seasons ?? []).slice(0, 10)},
    decisions: {basis: 'simulation' as const, items: decisions.slice(-50)},
    argumentation: {items: rubric, status: rubric.length ? 'reviewed' as const : rubricPending ? 'pending_review' as const : 'no_rubric' as const},
    riskRecovery, strengths, opportunities, recommendations, plan: planProgress(input.plans, view, now), map,
    guarantees: GUARANTEES,
  };
}

/** Descriptive behaviour inside fictional cases: how often decisions lowered the case's risk
 * metric and how often a worsened metric was later recovered. Not a competency, not performance. */
export function simulationRiskRecovery(attempts: SimulationAttempt[]) {
  let riskReducing = 0, riskIncreasing = 0, dips = 0, recovered = 0;
  const examples: {attemptId: string; metric: string; dropAt: number; recoveredAt: number}[] = [];
  for (const a of attempts) {
    for (const e of a.events) {
      if ('risk' in e.after) { const d = e.after.risk - (e.before.risk ?? 0); if (d < 0) riskReducing++; else if (d > 0) riskIncreasing++; }
    }
    const metrics = new Set(a.events.flatMap(e => Object.keys(e.after)).filter(m => m !== 'risk'));
    for (const m of metrics) for (let i = 0; i < a.events.length; i++) {
      const e = a.events[i]; if (!(e.after[m] < (e.before[m] ?? e.after[m]))) continue;
      dips++;
      const j = a.events.findIndex((x, k) => k > i && x.after[m] >= (e.before[m] ?? 0));
      if (j >= 0) { recovered++; if (examples.length < 5) examples.push({attemptId: a.id, metric: m, dropAt: e.sequence, recoveredAt: a.events[j].sequence}); }
    }
  }
  return {basis: 'simulation' as const, decisions: attempts.reduce((n, a) => n + a.events.length, 0), riskReducing, riskIncreasing, setbacks: dips, recovered,
    recoveryRate: dips ? round(recovered / dips) : null, examples,
    note: 'Comportamiento dentro de casos ficticios de Prisma. No es evidencia de competencia ni de desempeño laboral.'};
}

/* ------------------------------------------------------------------ */
/* Privacy: primary + complementary suppression                        */
/* ------------------------------------------------------------------ */
export type Cell = {value: number | null; suppressed: boolean};
/** Suppress counts in 1..MIN_CELL-1; if a row then has exactly one suppressed cell (recoverable
 * from the row total), also suppress the smallest released non-zero cell. */
export function suppressRow(counts: number[], min = MIN_CELL): Cell[] {
  const cells = counts.map(v => ({value: v > 0 && v < min ? null : v, suppressed: v > 0 && v < min}));
  if (cells.filter(c => c.suppressed).length === 1) {
    let idx = -1;
    counts.forEach((v, i) => { if (!cells[i].suppressed && v > 0 && (idx < 0 || v < counts[idx])) idx = i; });
    if (idx >= 0) cells[idx] = {value: null, suppressed: true};
    else cells.forEach((c, i) => { if (counts[i] === 0) cells[i] = {value: null, suppressed: true}; });
  }
  return cells;
}
const pct = (num: number | null, den: number) => num === null || den === 0 ? null : Math.round(num / den * 100);

function stateMatrix(snapshots: {states: Record<CompetencyKey, EvidenceState>}[]) {
  const ORDER: EvidenceState[] = ['validated', 'observed', 'pending_review', 'no_evidence'];
  const total = snapshots.length, released = total >= MIN_CELL;
  return KEYS.map(key => {
    const counts = ORDER.map(s => snapshots.filter(x => x.states[key] === s).length);
    const cells = released ? suppressRow(counts) : counts.map(() => ({value: null, suppressed: true}));
    return {key, name: COMPETENCIES[key], teamworkCritical: TEAMWORK_CRITICAL.includes(key),
      states: Object.fromEntries(ORDER.map((s, i) => [s, {...cells[i], percent: pct(cells[i].value, total)}])) as Record<EvidenceState, Cell & {percent: number | null}>};
  });
}
function monthlyCoverage(snapshots: {evolution: ReturnType<typeof competencyEvolution>}[]) {
  if (!snapshots.length) return [];
  const checkpoints = snapshots[0].evolution.checkpoints, total = snapshots.length, released = total >= MIN_CELL;
  return checkpoints.map((at, i) => {
    const verifiedPeople = snapshots.filter(s => s.evolution.series.some(x => x.points[i].level >= 3)).length;
    const perCompetency = KEYS.map(k => snapshots.filter(s => s.evolution.series.find(x => x.key === k)!.points[i].level >= 3).length);
    const cells = released ? suppressRow(perCompetency) : perCompetency.map(() => ({value: null, suppressed: true}));
    const vp = released && !(verifiedPeople > 0 && verifiedPeople < MIN_CELL) ? verifiedPeople : null;
    return {month: at.slice(0, 7), peopleWithVerified: vp, peopleWithVerifiedPercent: pct(vp, total),
      verifiedCoverage: Object.fromEntries(KEYS.map((k, j) => [k, pct(cells[j].value, total)])) as Record<CompetencyKey, number | null>};
  });
}
function goalTracking(people: {plans: ReturnType<typeof planProgress>}[]) {
  const goals = people.flatMap(p => p.plans.flatMap(pl => pl.goals.map(g => ({...g, overdue: pl.overdue && g.status !== 'met'}))));
  return {goals: goals.length, met: goals.filter(g => g.status === 'met').length, inProgress: goals.filter(g => g.status === 'in_progress').length,
    noEvidence: goals.filter(g => g.status === 'no_evidence').length, overdue: goals.filter(g => g.overdue).length};
}
function trainingPriorities(matrix: ReturnType<typeof stateMatrix>, gaps: Record<CompetencyKey, number>, total: number, catalog: CatalogItem[]) {
  return KEYS.map(k => {
    const row = matrix.find(r => r.key === k)!;
    const needing = gaps[k];
    return {key: k, name: COMPETENCIES[k], peopleBelowExpected: needing >= MIN_CELL ? needing : needing === 0 ? 0 : null,
      share: needing >= MIN_CELL ? pct(needing, total) : null, pendingReview: row.states.pending_review.value,
      teamworkCritical: TEAMWORK_CRITICAL.includes(k)};
  }).filter(p => (p.peopleBelowExpected ?? 0) > 0 || (p.pendingReview ?? 0) > 0)
    .sort((a, b) => (b.share ?? 0) - (a.share ?? 0) || Number(b.teamworkCritical) - Number(a.teamworkCritical) || a.name.localeCompare(b.name))
    .map(p => ({...p, reason: (p.pendingReview ?? 0) > 0 && !p.peopleBelowExpected ? 'Revisar evidencia pendiente antes de formar.' : 'Brecha frente al nivel esperado por puesto.',
      activities: catalog.filter(i => i.competencies.includes(p.key)).sort((a, b) => a.title.localeCompare(b.title)).slice(0, 3).map(i => ({key: i.contentKey, title: i.title, kind: i.kind}))}));
}
function gapCounts(snapshots: {view: View}[]) {
  return Object.fromEntries(KEYS.map(k => [k, snapshots.filter(s => { const c = s.view.competencies.find(x => x.key === k)!; return c.requiredLevel !== null && (c.validatedLevel ?? 0) < c.requiredLevel; }).length])) as Record<CompetencyKey, number>;
}

/* ------------------------------------------------------------------ */
/* MODULE 2 · Team leader                                              */
/* ------------------------------------------------------------------ */
/** `members` MUST be exactly the people in the leader's organization_access scope (excluding the leader). */
export function teamAnalytics(input: {organizationId: string; viewerId: string; members: MemberInput[]; catalog: CatalogItem[]; months?: number; now?: Date}) {
  const now = input.now ?? new Date(), months = input.months ?? 6;
  if (input.members.some(m => m.userId === input.viewerId)) fail('VIEWER_IN_OWN_TEAM');
  const people = input.members.map(m => {
    if (m.plans.some(p => p.userId !== m.userId) || m.evidence.some(e => e.user_id !== m.userId || e.organization_id !== input.organizationId)) fail('INVALID_ANALYTICS_SCOPE');
    const s = personSnapshot(m, input.organizationId, now, months);
    return {...s, member: m, plans: planProgress(m.plans, s.view, now)};
  });
  const total = people.length, matrix = stateMatrix(people), trend = monthlyCoverage(people), gaps = gapCounts(people);
  const lastEvidence = (m: MemberInput) => m.evidence.reduce((t, e) => Math.max(t, Date.parse(e.observed_at)), 0);
  // 4 · Evidence-based growth (level up backed by evidence ids). Alphabetical: never a ranking.
  const growth = people.flatMap(p => p.evolution.series.flatMap(s => s.changes.filter(c => c.direction === 'up' && c.evidenceIds.length)
    .map(c => ({userId: p.member.userId, displayName: p.member.displayName, key: s.key, name: s.name, from: c.from, to: c.to, month: c.at.slice(0, 7), evidenceIds: c.evidenceIds}))))
    .sort((a, b) => a.displayName.localeCompare(b.displayName) || a.name.localeCompare(b.name));
  // 5 · Coaching opportunities: concrete, reviewable reasons. Not a performance judgement.
  const coaching = people.map(p => {
    const reasons: {code: string; detail: string}[] = [];
    const pending = KEYS.filter(k => p.states[k] === 'pending_review');
    if (pending.length) reasons.push({code: 'review_pending', detail: `Evidencia esperando revisión en ${pending.map(k => COMPETENCIES[k]).join(', ')}.`});
    const overdue = p.plans.filter(pl => pl.overdue && pl.goals.some(g => g.status !== 'met'));
    if (overdue.length) reasons.push({code: 'plan_overdue', detail: `${overdue.length} plan(es) de desarrollo vencido(s) con objetivos abiertos.`});
    const last = lastEvidence(p.member);
    if (!last || now.getTime() - last > 60 * 86400000) reasons.push({code: 'no_recent_practice', detail: last ? 'Sin práctica registrada en los últimos 60 días.' : 'Aún no hay práctica registrada.'});
    return {userId: p.member.userId, displayName: p.member.displayName, reasons};
  }).filter(c => c.reasons.length).sort((a, b) => a.displayName.localeCompare(b.displayName));
  const previous = trend.at(-2), current = trend.at(-1);
  return {
    contractVersion: ANALYTICS_CONTRACT_VERSION, kind: 'prisma_team_analytics' as const, audience: 'authorized_team_leader' as const,
    organizationId: input.organizationId, readAt: now.toISOString(), population: total, minimumCell: MIN_CELL,
    aggregatesReleased: total >= MIN_CELL,
    progress: {peopleWithVerified: current?.peopleWithVerified ?? null, peopleWithRecentPractice: suppressCount(people.filter(p => now.getTime() - lastEvidence(p.member) <= 30 * 86400000).length, total),
      goals: total >= MIN_CELL ? goalTracking(people) : null},
    heatmap: matrix, trend,
    periodComparison: previous && current ? {from: previous.month, to: current.month,
      deltas: KEYS.map(k => ({key: k, name: COMPETENCIES[k], delta: current.verifiedCoverage[k] === null || previous.verifiedCoverage[k] === null ? null : current.verifiedCoverage[k]! - previous.verifiedCoverage[k]!}))} : null,
    teamworkCritical: matrix.filter(r => r.teamworkCritical),
    growth, coaching,
    trainingProposals: total >= MIN_CELL ? trainingPriorities(matrix, gaps, total, input.catalog).slice(0, 5) : [],
    /** Per-person states for people the leader is authorized to supervise. No Prisma decisions, no private histories. */
    people: people.map(p => ({userId: p.member.userId, displayName: p.member.displayName, states: p.states,
      goals: p.plans.flatMap(pl => pl.goals.map(g => ({key: g.key, status: g.status, overdue: pl.overdue})))})).sort((a, b) => a.displayName.localeCompare(b.displayName)),
    guarantees: GUARANTEES,
  };
}
function suppressCount(v: number, total: number) { return total < MIN_CELL || (v > 0 && v < MIN_CELL) ? null : v; }

/* ------------------------------------------------------------------ */
/* MODULE 3 · Administration                                           */
/* ------------------------------------------------------------------ */
export function organizationAnalytics(input: {organizationId: string; members: MemberInput[]; teams: {id: string; name: string}[]; catalog: CatalogItem[];
  cohorts?: [string, string] | null; months?: number; now?: Date}) {
  const now = input.now ?? new Date(), months = input.months ?? 6;
  const people = input.members.map(m => {
    if (m.evidence.some(e => e.user_id !== m.userId || e.organization_id !== input.organizationId)) fail('INVALID_ANALYTICS_SCOPE');
    const s = personSnapshot(m, input.organizationId, now, months);
    return {...s, member: m, plans: planProgress(m.plans, s.view, now)};
  });
  const total = people.length;
  const UNASSIGNED = {id: 'unassigned', name: 'Sin equipo asignado'};
  const units = [...input.teams, UNASSIGNED].map(t => ({...t, people: people.filter(p => t.id === 'unassigned' ? !p.member.teamIds.length : p.member.teamIds.includes(t.id))}))
    .filter(u => u.people.length > 0);
  // Complementary suppression across units: never leave exactly one small unit derivable from the org total.
  const small = units.filter(u => u.people.length < MIN_CELL);
  if (small.length === 1) { const next = units.filter(u => u.people.length >= MIN_CELL).sort((a, b) => a.people.length - b.people.length)[0]; if (next) small.push(next); }
  const suppressedIds = new Set(small.map(u => u.id));
  const active = (p: typeof people[number], days: number) => p.member.evidence.some(e => now.getTime() - Date.parse(e.observed_at) <= days * 86400000);
  const unitRows = units.map(u => {
    const released = !suppressedIds.has(u.id), n = u.people.length;
    if (!released) return {id: u.id, name: u.name, population: null, suppressed: true as const, heatmap: null, trend: null, participation: null, planCompletion: null, gaps: null};
    const g = gapCounts(u.people);
    return {id: u.id, name: u.name, population: n, suppressed: false as const, heatmap: stateMatrix(u.people), trend: monthlyCoverage(u.people),
      participation: {active30: suppressCount(u.people.filter(p => active(p, 30)).length, n), percent: pct(suppressCount(u.people.filter(p => active(p, 30)).length, n), n)},
      planCompletion: goalTracking(u.people),
      gaps: KEYS.map(k => ({key: k, name: COMPETENCIES[k], peopleBelowExpected: suppressCount(g[k], n), share: pct(suppressCount(g[k], n), n)}))};
  });
  const matrix = stateMatrix(people), gaps = gapCounts(people), trend = monthlyCoverage(people);
  const pendingCells = KEYS.reduce((s, k) => s + people.filter(p => p.states[k] === 'pending_review').length, 0);
  const noEvidenceShare = total ? Math.round(KEYS.reduce((s, k) => s + people.filter(p => p.states[k] === 'no_evidence').length, 0) / (total * KEYS.length) * 100) : null;
  const active30 = suppressCount(people.filter(p => active(p, 30)).length, total);
  const goals = total >= MIN_CELL ? goalTracking(people) : null;
  // 6 · Authorized cohort comparison: only between two released units.
  let cohortComparison = null;
  if (input.cohorts) {
    const [a, b] = input.cohorts.map(id => unitRows.find(u => u.id === id));
    if (!a || !b || a.suppressed || b.suppressed) cohortComparison = {status: 'suppressed' as const};
    else cohortComparison = {status: 'released' as const, a: {id: a.id, name: a.name}, b: {id: b.id, name: b.name},
      rows: KEYS.map(k => ({key: k, name: COMPETENCIES[k], a: a.heatmap!.find(r => r.key === k)!.states.validated.percent, b: b.heatmap!.find(r => r.key === k)!.states.validated.percent}))};
  }
  return {
    contractVersion: ANALYTICS_CONTRACT_VERSION, kind: 'prisma_organization_analytics' as const, audience: 'organization_admin_aggregate' as const,
    organizationId: input.organizationId, readAt: now.toISOString(), population: total, minimumCell: MIN_CELL, aggregatesReleased: total >= MIN_CELL,
    participation: {active30, percent: pct(active30, total), note: 'Personas con práctica registrada en 30 días.'},
    completion: goals, coverage: matrix, trend, units: unitRows, cohortComparison,
    priorities: total >= MIN_CELL ? trainingPriorities(matrix, gaps, total, input.catalog).slice(0, 6) : [],
    investment: total >= MIN_CELL ? [
      {key: 'review_capacity', label: 'Capacidad de revisión', value: pendingCells, unit: 'competencias con evidencia pendiente', guidance: pendingCells ? 'Asignar tiempo de revisores evitaría que la evidencia quede sin validar.' : 'Sin rezago de revisión.'},
      {key: 'training', label: 'Formación', value: noEvidenceShare, unit: '% de competencia-persona sin evidencia', guidance: 'Orienta inversión en práctica guiada donde no hay evidencia.'},
      {key: 'engagement', label: 'Acompañamiento', value: pct(active30, total), unit: '% con práctica en 30 días', guidance: 'Un valor bajo sugiere invertir en acompañamiento antes que en contenido nuevo.'},
      {key: 'goals', label: 'Planes de desarrollo', value: goals && goals.goals ? pct(goals.met, goals.goals) : null, unit: '% de objetivos alcanzados', guidance: 'Mide si los planes acordados se cumplen.'},
    ] : [],
    simulationSource: {status: 'not_aggregated' as const, reason: 'Los intentos Prisma son personales; no se agregan a la vista empresarial.'},
    guarantees: GUARANTEES,
  };
}

/* ------------------------------------------------------------------ */
/* Monthly report (aggregates only)                                    */
/* ------------------------------------------------------------------ */
export function monthlyReportRows(org: ReturnType<typeof organizationAnalytics>, month: string) {
  if (!MONTH.test(month)) fail('INVALID_REPORT_MONTH');
  const rows: (string | number | null)[][] = [['seccion', 'unidad', 'competencia', 'indicador', 'valor']];
  rows.push(['resumen', 'organizacion', '', 'poblacion', org.population], ['resumen', 'organizacion', '', 'participacion_30d_%', org.participation.percent]);
  for (const r of org.coverage) for (const s of ['validated', 'observed', 'pending_review', 'no_evidence'] as EvidenceState[]) rows.push(['cobertura', 'organizacion', r.name, STATE_LABELS[s] + ' %', r.states[s].percent]);
  for (const u of org.units) {
    if (u.suppressed) { rows.push(['unidad', u.name, '', 'suprimido_grupo_pequeno', null]); continue; }
    rows.push(['unidad', u.name, '', 'poblacion', u.population], ['unidad', u.name, '', 'participacion_30d_%', u.participation!.percent]);
    for (const g of u.gaps!) rows.push(['brecha', u.name, g.name, 'personas_bajo_esperado_%', g.share]);
  }
  for (const p of org.priorities) rows.push(['prioridad', 'organizacion', p.name, 'personas_bajo_esperado_%', p.share]);
  const t = org.trend.find(x => x.month === month);
  if (t) for (const k of KEYS) rows.push(['tendencia', 'organizacion', COMPETENCIES[k], `validada_% ${month}`, t.verifiedCoverage[k]]);
  return rows;
}
/** CSV with spreadsheet formula-injection protection; null = suppressed/unknown. */
export function toCsv(rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => {
    if (v === null) return '';
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = "'" + s;
    return /[",\n\r;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/* helpers */
function avg(v: number[]) { return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }
function round(v: number | null) { return v === null ? null : Math.round(v * 100) / 100; }
function countStates(states: EvidenceState[]) {
  return {validated: states.filter(s => s === 'validated').length, observed: states.filter(s => s === 'observed').length,
    pending_review: states.filter(s => s === 'pending_review').length, no_evidence: states.filter(s => s === 'no_evidence').length};
}
