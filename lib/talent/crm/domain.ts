import {
  ACCOUNT_TRANSITIONS, ACTIVE_VACANCY_STATUSES, DEFAULT_PIPELINE, EDITABLE_VACANCY_STATUSES, RPO_MAX_CAPACITY,
  TIER_POLICIES, TalentError, VACANCY_TRANSITIONS,
} from './contract.ts';
import type {
  AccountStatus, Actor, Candidate, Competency, Profile, Requirements, ServiceContract, ServiceTier, Skill,
  StageDef, TalentAccount, Vacancy, VacancyStatus, WorkLog,
} from './contract.ts';

/* ───────────── permissions ───────────── */
export const PERMISSIONS = {
  'account.read': ['owner', 'admin', 'recruiter'],
  'account.create': ['owner', 'admin'],
  'account.update': ['owner', 'admin'],
  'account.archive': ['owner'],
  'diagnosis.write': ['owner', 'admin', 'recruiter'],
  'contract.write': ['owner'],
  'vacancy.write': ['owner', 'admin', 'recruiter'],
  'vacancy.approve': ['owner', 'admin'],
  'vacancy.archive': ['owner'],
  'pipeline.write': ['owner', 'admin', 'recruiter'],
  'worklog.write': ['owner', 'admin', 'recruiter'],
  'report.read': ['owner', 'admin'],
} as const;
export type Permission = keyof typeof PERMISSIONS;

export function canAccessAccount(actor: Actor, accountId: string): boolean {
  return actor.role === 'owner' || actor.role === 'admin' || actor.accounts.includes(accountId);
}
export function can(actor: Actor, permission: Permission, accountId?: string): boolean {
  if (!(PERMISSIONS[permission] as readonly string[]).includes(actor.role)) return false;
  return accountId === undefined || canAccessAccount(actor, accountId);
}
export function assertCan(actor: Actor, permission: Permission, accountId?: string): void {
  if (!can(actor, permission, accountId)) throw new TalentError('FORBIDDEN', permission);
}

/* ───────────── validation helpers ───────────── */
const clean = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
export function text(v: unknown, field: string, min: number, max: number): string {
  const s = clean(v);
  if (s.length < min || s.length > max) throw new TalentError('INVALID_' + field.toUpperCase(), field);
  return s;
}
export function optionalText(v: unknown, field: string, max: number): string | null {
  const s = clean(v);
  if (!s) return null;
  return text(s, field, 1, max);
}
export function list(v: unknown, field: string, maxItems: number, maxLen = 200): string[] {
  const raw = Array.isArray(v) ? v : String(v ?? '').split(/\r?\n/);
  const items = raw.map(clean).filter(Boolean);
  if (items.length > maxItems) throw new TalentError('INVALID_' + field.toUpperCase(), field);
  return items.map(s => text(s, field, 1, maxLen));
}
/** Exact MXN → cents; rejects exponent, negatives and more than two decimals. */
export function moneyCents(v: unknown, field = 'budget'): number | null {
  const s = clean(v);
  if (!s) return null;
  if (!/^(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$/.test(s)) throw new TalentError('INVALID_' + field.toUpperCase(), field);
  const [whole, dec = ''] = s.split('.');
  return Number(whole) * 100 + Number(dec.padEnd(2, '0'));
}
export function intIn(v: unknown, field: string, min: number, max: number): number {
  const s = clean(v);
  if (!/^-?[0-9]{1,9}$/.test(s)) throw new TalentError('INVALID_' + field.toUpperCase(), field);
  const n = Number(s);
  if (n < min || n > max) throw new TalentError('INVALID_' + field.toUpperCase(), field);
  return n;
}
export function oneOf<T extends string>(v: unknown, values: readonly T[], field: string): T {
  const s = clean(v);
  if (!(values as readonly string[]).includes(s)) throw new TalentError('INVALID_' + field.toUpperCase(), field);
  return s as T;
}
export function isoDate(v: unknown, field: string): string {
  const s = clean(v);
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s) || Number.isNaN(Date.parse(s + 'T00:00:00Z'))) throw new TalentError('INVALID_' + field.toUpperCase(), field);
  return s;
}

/** Skills as "Nombre:nivel[:req]" lines, e.g. "SQL:4:req". */
export function parseSkills(v: unknown): Skill[] {
  const lines = Array.isArray(v) ? v.map(String) : String(v ?? '').split(/\r?\n/);
  const skills: Skill[] = [];
  for (const line of lines.map(clean).filter(Boolean)) {
    const [name, level = '3', req = ''] = line.split(':').map(x => x.trim());
    skills.push({ name: text(name, 'skill', 2, 80), level: intIn(level, 'skill_level', 1, 5), required: /^(req|si|sí|yes|1|true)$/i.test(req) });
  }
  if (skills.length > 25) throw new TalentError('INVALID_SKILLS');
  const names = new Set(skills.map(s => s.name.toLowerCase()));
  if (names.size !== skills.length) throw new TalentError('DUPLICATE_SKILL');
  return skills;
}
export function validateRequirements(r: Requirements): Requirements {
  return {
    skills: parseSkills(r.skills.map(s => `${s.name}:${s.level}:${s.required ? 'req' : ''}`)),
    responsibilities: list(r.responsibilities, 'responsibilities', 15),
    outcomes: list(r.outcomes, 'outcomes', 10),
  };
}
export function validateBudget(min: number | null, max: number | null): void {
  if (min !== null && max !== null && min > max) throw new TalentError('INVALID_BUDGET_RANGE');
  if (max !== null && max > 100_000_000_00) throw new TalentError('INVALID_BUDGET');
}
export function validatePipeline(stages: StageDef[]): StageDef[] {
  if (stages.length < 2 || stages.length > 10) throw new TalentError('INVALID_PIPELINE');
  const keys = new Set<string>();
  const out = stages.map(s => {
    const key = clean(s.key).toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,31}$/.test(key) || keys.has(key)) throw new TalentError('INVALID_PIPELINE');
    keys.add(key);
    return { key, label: text(s.label, 'stage_label', 2, 60), sla_days: intIn(String(s.sla_days), 'sla_days', 1, 90) };
  });
  return out;
}
/** Pipeline as "key|Etiqueta|días" lines. */
export function parsePipeline(v: unknown): StageDef[] {
  const lines = String(v ?? '').split(/\r?\n/).map(clean).filter(Boolean);
  return validatePipeline(lines.map(l => { const [key, label, sla] = l.split('|').map(x => x.trim()); return { key, label, sla_days: Number(sla) }; }));
}
export function validateScorecard(card: Competency[]): Competency[] {
  if (card.length < 3 || card.length > 10) throw new TalentError('INVALID_SCORECARD_SIZE');
  const out = card.map(c => ({
    competency: text(c.competency, 'competency', 2, 80),
    weight: intIn(String(c.weight), 'weight', 1, 100),
    description: text(c.description, 'competency_description', 3, 300),
    indicators: list(c.indicators, 'indicators', 6),
  }));
  const total = out.reduce((a, c) => a + c.weight, 0);
  if (total !== 100) throw new TalentError('SCORECARD_WEIGHTS_NOT_100');
  if (new Set(out.map(c => c.competency.toLowerCase())).size !== out.length) throw new TalentError('DUPLICATE_COMPETENCY');
  return out;
}
/** Scorecard as "Competencia|peso|descripción|indicador; indicador" lines. */
export function parseScorecard(v: unknown): Competency[] {
  const lines = String(v ?? '').split(/\r?\n/).map(clean).filter(Boolean);
  return validateScorecard(lines.map(l => {
    const [competency, weight, description, indicators = ''] = l.split('|').map(x => x.trim());
    return { competency, weight: Number(weight), description, indicators: indicators.split(';').map(x => x.trim()).filter(Boolean) };
  }));
}
export function validateProfile(p: Profile): Profile {
  return {
    summary: text(p.summary, 'summary', 10, 600),
    mission: text(p.mission, 'mission', 10, 400),
    responsibilities: list(p.responsibilities, 'responsibilities', 15),
    outcomes_90d: list(p.outcomes_90d, 'outcomes_90d', 10),
    must_have: list(p.must_have, 'must_have', 15),
    nice_to_have: list(p.nice_to_have, 'nice_to_have', 15),
  };
}

/* ───────────── state machines ───────────── */
export function canTransitionAccount(from: AccountStatus, to: AccountStatus): boolean {
  return ACCOUNT_TRANSITIONS[from].includes(to);
}
export function canTransitionVacancy(from: VacancyStatus, to: VacancyStatus): boolean {
  return VACANCY_TRANSITIONS[from].includes(to);
}
export const isEditableVacancy = (v: Pick<Vacancy, 'status'>) => EDITABLE_VACANCY_STATUSES.includes(v.status);
export const isActiveVacancy = (v: Pick<Vacancy, 'status'>) => ACTIVE_VACANCY_STATUSES.includes(v.status);

export type TransitionContext = {
  vacancy: Vacancy; to: VacancyStatus; account: TalentAccount; contract: ServiceContract | null;
  activeOnContract: number; candidates: Candidate[]; reason?: string | null;
};
/** Guards for a vacancy transition. Throws TalentError with a stable code. */
export function assertVacancyTransition(ctx: TransitionContext): void {
  const { vacancy: v, to } = ctx;
  if (!canTransitionVacancy(v.status, to)) throw new TalentError('INVALID_TRANSITION', `${v.status}->${to}`);
  if (ctx.account.status === 'archived' || ctx.account.status === 'paused') {
    if (!['cancelled', 'archived', 'on_hold'].includes(to)) throw new TalentError('ACCOUNT_NOT_OPERABLE');
  }
  if (to === 'intake_review' && !v.profile) throw new TalentError('PROFILE_REQUIRED');
  if (to === 'approved') {
    if (!v.profile) throw new TalentError('PROFILE_REQUIRED');
    validateScorecard(v.scorecard);
    if (v.budget_max_cents === null) throw new TalentError('BUDGET_REQUIRED');
    if (!v.requirements.skills.some(s => s.required)) throw new TalentError('REQUIRED_SKILL_MISSING');
  }
  const consumes = ACTIVE_VACANCY_STATUSES.includes(to) && !ACTIVE_VACANCY_STATUSES.includes(v.status);
  if (consumes || to === 'sourcing') {
    if (!ctx.contract || ctx.contract.status !== 'active' || ctx.contract.account_id !== v.account_id) throw new TalentError('ACTIVE_CONTRACT_REQUIRED');
    if (consumes) assertCapacity(ctx.contract, ctx.activeOnContract);
    if (v.exclusive && !ctx.contract.exclusive) throw new TalentError('EXCLUSIVE_NOT_CONTRACTED');
  }
  if (to === 'filled' && !ctx.candidates.some(c => c.vacancy_id === v.id && c.status === 'hired')) throw new TalentError('HIRED_CANDIDATE_REQUIRED');
  if (to === 'cancelled' && !clean(ctx.reason)) throw new TalentError('REASON_REQUIRED');
  if (to === 'archived' && !['filled', 'cancelled'].includes(v.status)) throw new TalentError('ARCHIVE_ONLY_CLOSED');
}

export function contractCapacity(c: Pick<ServiceContract, 'tier' | 'max_active_vacancies'>): number {
  const fixed = TIER_POLICIES[c.tier].maxActiveVacancies;
  return fixed ?? c.max_active_vacancies;
}
export function assertCapacity(c: ServiceContract, activeNow: number): void {
  if (activeNow >= contractCapacity(c)) throw new TalentError('CAPACITY_EXCEEDED', `${activeNow}/${contractCapacity(c)}`);
}
export function validateContract(tier: ServiceTier, exclusive: boolean, maxActive: number | null): { max_active_vacancies: number; exclusive: boolean } {
  const policy = TIER_POLICIES[tier];
  if (exclusive && !policy.allowsExclusive) throw new TalentError('EXCLUSIVE_NOT_ALLOWED_FOR_TIER');
  if (tier === 'rpo') {
    if (maxActive === null || maxActive < 1 || maxActive > RPO_MAX_CAPACITY) throw new TalentError('INVALID_RPO_CAPACITY');
    return { max_active_vacancies: maxActive, exclusive };
  }
  return { max_active_vacancies: policy.maxActiveVacancies!, exclusive: tier === 'executive' ? true : exclusive };
}

/* ───────────── Vacancy Architect ───────────── */
const sentence = (s: string) => { const t = s.trim().replace(/\s+/g, ' '); return t ? t[0].toUpperCase() + t.slice(1).replace(/[.\s]*$/, '.') : t; };
const CORE_COMPETENCIES: Competency[] = [
  { competency: 'Resolución del problema operativo', weight: 0, description: 'Entiende y ataca la causa del problema que originó la vacante.', indicators: ['Diagnostica con datos', 'Propone un plan de 90 días medible'] },
  { competency: 'Ownership y ejecución', weight: 0, description: 'Cumple compromisos y escala riesgos a tiempo.', indicators: ['Ejemplos de entregas de punta a punta', 'Gestiona prioridades en conflicto'] },
  { competency: 'Comunicación y colaboración', weight: 0, description: 'Alinea a las áreas involucradas y documenta decisiones.', indicators: ['Explica trade-offs con claridad', 'Recibe y da retroalimentación'] },
];
/**
 * Deterministic draft built from the operational problem and requirements.
 * The output is a starting point: the recruiter edits it and approval re-validates it.
 */
export function architectVacancy(input: { title: string; operational_problem: string; diagnosis?: { impact: string; urgency: number } | null; requirements: Requirements; seniority: string }): { profile: Profile; scorecard: Competency[] } {
  const req = input.requirements;
  const must = req.skills.filter(s => s.required);
  const nice = req.skills.filter(s => !s.required);
  const problem = sentence(input.operational_problem);
  const profile: Profile = {
    summary: sentence(`${input.title} (${input.seniority}) para resolver: ${input.operational_problem}`).slice(0, 600),
    mission: sentence(`Resolver en los primeros 90 días: ${input.operational_problem}${input.diagnosis ? `; impacto actual: ${input.diagnosis.impact}` : ''}`).slice(0, 400),
    responsibilities: req.responsibilities.length ? req.responsibilities.map(sentence) : [sentence(`Diagnosticar y corregir: ${problem}`), 'Reportar avance semanal con indicadores acordados.'],
    outcomes_90d: req.outcomes.length ? req.outcomes.map(sentence) : ['Plan de acción aprobado en 30 días.', 'Indicador principal del problema mejorado en 90 días.'],
    must_have: must.map(s => `${s.name} (nivel ${s.level}/5)`),
    nice_to_have: nice.map(s => `${s.name} (nivel ${s.level}/5)`),
  };
  const skillComps: Competency[] = [...must, ...nice]
    .sort((a, b) => Number(b.required) - Number(a.required) || b.level - a.level)
    .slice(0, 7 - (input.diagnosis && input.diagnosis.urgency >= 4 ? 1 : 0))
    .map(s => ({ competency: s.name, weight: 0, description: `Dominio de ${s.name} a nivel ${s.level}/5${s.required ? ' (indispensable)' : ''}.`, indicators: [`Ejercicio práctico de ${s.name}`, 'Evidencia de resultados previos'] }));
  const all = [CORE_COMPETENCIES[0], ...skillComps, CORE_COMPETENCIES[1], CORE_COMPETENCIES[2]].map(c => ({ ...c, indicators: [...c.indicators] }));
  const raw = all.map(c => {
    if (c.competency === CORE_COMPETENCIES[0].competency) return input.diagnosis && input.diagnosis.urgency >= 4 ? 5 : 4;
    const s = req.skills.find(k => k.name === c.competency);
    return s ? s.level + (s.required ? 2 : 0) : 2;
  });
  return { profile: validateProfile(profile), scorecard: validateScorecard(normalizeWeights(all, raw)) };
}
/** Largest-remainder normalisation so weights are integers summing exactly 100. */
export function normalizeWeights(card: Competency[], raw: number[]): Competency[] {
  const total = raw.reduce((a, b) => a + b, 0) || 1;
  const exact = raw.map(r => (r * 100) / total);
  const floor = exact.map(e => Math.max(1, Math.floor(e)));
  let left = 100 - floor.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left !== 0; k = (k + 1) % order.length) {
    const i = order[k][1];
    if (left > 0) { floor[i]++; left--; } else if (floor[i] > 1) { floor[i]--; left++; }
  }
  return card.map((c, i) => ({ ...c, weight: floor[i] }));
}

/* ───────────── SLA & reports ───────────── */
const DAY = 86_400_000;
export const daysBetween = (from: string, to: Date) => Math.max(0, Math.floor((to.getTime() - Date.parse(from)) / DAY));

export type SlaStatus = { candidate_id: string; stage: string; days_in_stage: number; sla_days: number; breached: boolean };
export function candidateSla(v: Pick<Vacancy, 'pipeline'>, c: Candidate, now = new Date()): SlaStatus | null {
  if (c.status !== 'active') return null;
  const stage = v.pipeline.find(s => s.key === c.stage);
  if (!stage) return null;
  const days = daysBetween(c.stage_entered_at, now);
  return { candidate_id: c.id, stage: c.stage, days_in_stage: days, sla_days: stage.sla_days, breached: days > stage.sla_days };
}
export function shortlistSla(v: Vacancy, contract: ServiceContract | null, candidates: Candidate[], now = new Date()): { due_days: number; elapsed: number; met: boolean | null; breached: boolean } {
  const due = TIER_POLICIES[contract?.tier ?? 'essential'].shortlistSlaDays;
  if (!v.opened_at) return { due_days: due, elapsed: 0, met: null, breached: false };
  const beyondFirst = new Set(v.pipeline.slice(2).map(s => s.key));
  const shortlisted = candidates.some(c => c.vacancy_id === v.id && (beyondFirst.has(c.stage) || c.status === 'hired'));
  const elapsed = daysBetween(v.opened_at, v.closed_at ? new Date(v.closed_at) : now);
  return { due_days: due, elapsed, met: shortlisted ? true : null, breached: !shortlisted && elapsed > due };
}

export type VacancyReport = {
  vacancy_id: string; title: string; status: VacancyStatus; days_open: number; hours: number; cost_cents: number;
  candidates: number; hired: number; sla_breaches: number; cost_per_hire_cents: number | null;
};
export function vacancyReport(v: Vacancy, candidates: Candidate[], logs: WorkLog[], now = new Date()): VacancyReport {
  const mine = candidates.filter(c => c.vacancy_id === v.id);
  const work = logs.filter(l => l.vacancy_id === v.id);
  const cost = work.reduce((a, l) => a + l.cost_cents, 0);
  const hired = mine.filter(c => c.status === 'hired').length;
  return {
    vacancy_id: v.id, title: v.title, status: v.status,
    days_open: v.opened_at ? daysBetween(v.opened_at, v.closed_at ? new Date(v.closed_at) : now) : 0,
    hours: Math.round(work.reduce((a, l) => a + l.minutes, 0) / 6) / 10,
    cost_cents: cost, candidates: mine.length, hired,
    sla_breaches: mine.map(c => candidateSla(v, c, now)).filter(s => s?.breached).length,
    cost_per_hire_cents: hired ? Math.round(cost / hired) : null,
  };
}
export function accountReport(vacancies: Vacancy[], candidates: Candidate[], logs: WorkLog[], now = new Date()) {
  const rows = vacancies.map(v => vacancyReport(v, candidates, logs, now));
  const filled = rows.filter(r => r.status === 'filled' || (r.status === 'archived' && r.hired > 0));
  return {
    rows,
    total_hours: Math.round(rows.reduce((a, r) => a + r.hours, 0) * 10) / 10,
    total_cost_cents: rows.reduce((a, r) => a + r.cost_cents, 0),
    avg_days_to_fill: filled.length ? Math.round(filled.reduce((a, r) => a + r.days_open, 0) / filled.length) : null,
    sla_breaches: rows.reduce((a, r) => a + r.sla_breaches, 0),
  };
}

/* ───────────── filters ───────────── */
export type AccountFilter = { status?: AccountStatus | 'all'; q?: string; includeArchived?: boolean };
export function filterAccounts(rows: TalentAccount[], f: AccountFilter): TalentAccount[] {
  const q = clean(f.q).toLowerCase();
  return rows.filter(a =>
    (f.status && f.status !== 'all' ? a.status === f.status : f.includeArchived || a.status !== 'archived') &&
    (!q || a.name.toLowerCase().includes(q) || (a.industry ?? '').toLowerCase().includes(q)));
}
export type VacancyFilter = { status?: VacancyStatus | 'active' | 'all'; tier?: ServiceTier; q?: string; exclusive?: boolean };
export function filterVacancies(rows: Vacancy[], contracts: ServiceContract[], f: VacancyFilter): Vacancy[] {
  const q = clean(f.q).toLowerCase();
  const tierOf = (v: Vacancy) => contracts.find(c => c.id === v.contract_id && c.account_id === v.account_id)?.tier;
  return rows.filter(v =>
    (!f.status || f.status === 'all' ? v.status !== 'archived' || f.status === 'all' : f.status === 'active' ? isActiveVacancy(v) : v.status === f.status) &&
    (!f.tier || tierOf(v) === f.tier) &&
    (f.exclusive === undefined || v.exclusive === f.exclusive) &&
    (!q || v.title.toLowerCase().includes(q) || v.operational_problem.toLowerCase().includes(q)));
}

export const DEFAULT_STAGES = (): StageDef[] => DEFAULT_PIPELINE.map(s => ({ ...s }));
