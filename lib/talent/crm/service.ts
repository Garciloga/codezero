import { ACCOUNT_STATUSES, CANDIDATE_STATUSES, SERVICE_TIERS, TABLES, TalentError, VACANCY_STATUSES, WORK_KINDS } from './contract.ts';
import type {
  AccountStatus, Actor, Candidate, CandidateStatus, Competency, Diagnosis, Profile, ServiceContract, StageDef,
  TableName, Tables, TalentAccount, TimelineEvent, Vacancy, VacancyStatus, WorkLog,
} from './contract.ts';
import {
  accountReport, architectVacancy, assertCan, assertVacancyTransition, canAccessAccount, canTransitionAccount,
  DEFAULT_STAGES, filterAccounts, filterVacancies, intIn, isActiveVacancy, isEditableVacancy, isoDate, list, moneyCents,
  oneOf, optionalText, parseSkills, text, validateBudget, validateContract, validatePipeline, validateProfile,
  validateScorecard, candidateSla, shortlistSla,
} from './domain.ts';
import type { AccountFilter, VacancyFilter } from './domain.ts';

/**
 * Persistence port. Every read and write is keyed by `account_id`; an implementation must never
 * return or modify a row whose account differs from the one requested (zero cross-client data).
 * Writes record the timeline atomically (DB trigger in Postgres, same call in memory).
 */
export interface TalentStore {
  /** `accountIds === null` means every account (owner/admin scope). */
  list<T extends TableName>(table: T, accountIds: readonly string[] | null): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, accountId: string, id: string): Promise<Tables[T] | null>;
  insert<T extends TableName>(table: T, row: Tables[T]): Promise<Tables[T]>;
  /** Optimistic update: throws VERSION_CONFLICT when `expectedVersion` is stale, NOT_FOUND when id/account mismatch. */
  update<T extends TableName>(table: T, accountId: string, id: string, expectedVersion: number, patch: Partial<Tables[T]>, actorId: string): Promise<Tables[T]>;
  timeline(accountId: string, entityId?: string): Promise<TimelineEvent[]>;
  /** Recruiter assignments (talent_account_members). */
  assignMember(accountId: string, userId: string): Promise<void>;
  memberAccounts(userId: string): Promise<string[]>;
}

const TRACKED = ['status', 'stage', 'title', 'profile', 'scorecard', 'pipeline', 'requirements', 'budget_min_cents', 'budget_max_cents', 'exclusive', 'contract_id', 'max_active_vacancies', 'status_reason'];
/** Same derivation as the SQL trigger talent_audit_row(). */
export function auditAction(entity: string, before: Record<string, unknown> | null, after: Record<string, unknown>): { action: string; data: Record<string, unknown> } {
  if (!before) return { action: entity + '.created', data: { status: after.status ?? null } };
  if (before.status !== after.status) return { action: entity + '.status', data: { from: before.status, to: after.status, reason: after.status_reason ?? null } };
  if ('stage' in after && before.stage !== after.stage) return { action: entity + '.stage', data: { from: before.stage, to: after.stage } };
  const changed = TRACKED.filter(k => k in after && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  return { action: entity + '.updated', data: { fields: changed } };
}
export const ENTITY_OF: Record<TableName, string> = { accounts: 'account', diagnoses: 'diagnosis', contracts: 'contract', vacancies: 'vacancy', candidates: 'candidate', work_logs: 'work_log' };

/** In-memory store with the same isolation and audit semantics as Postgres. Used by tests and the E2E fixture. */
export class MemoryTalentStore implements TalentStore {
  rows: { [K in TableName]: Tables[K][] } = { accounts: [], diagnoses: [], contracts: [], vacancies: [], candidates: [], work_logs: [] };
  events: TimelineEvent[] = [];
  now: () => Date;
  constructor(now: () => Date = () => new Date()) { this.now = now; }
  private clone<X>(x: X): X { return structuredClone(x); }
  async list<T extends TableName>(table: T, accountIds: readonly string[] | null): Promise<Tables[T][]> {
    return (this.rows[table] as Tables[T][]).filter(r => accountIds === null || accountIds.includes(r.account_id)).map(r => this.clone(r));
  }
  async get<T extends TableName>(table: T, accountId: string, id: string): Promise<Tables[T] | null> {
    const r = (this.rows[table] as Tables[T][]).find(x => x.id === id && x.account_id === accountId);
    return r ? this.clone(r) : null;
  }
  async insert<T extends TableName>(table: T, row: Tables[T]): Promise<Tables[T]> {
    this.assertParents(table, row as unknown as Record<string, unknown>);
    if ((this.rows[table] as Tables[T][]).some(x => x.id === row.id)) throw new TalentError('DUPLICATE_ID');
    (this.rows[table] as Tables[T][]).push(this.clone(row));
    this.audit(table, null, row as unknown as Record<string, unknown>, row.updated_by);
    return this.clone(row);
  }
  async update<T extends TableName>(table: T, accountId: string, id: string, expectedVersion: number, patch: Partial<Tables[T]>, actorId: string): Promise<Tables[T]> {
    const arr = this.rows[table] as Tables[T][];
    const i = arr.findIndex(x => x.id === id && x.account_id === accountId);
    if (i < 0) throw new TalentError('NOT_FOUND');
    const before = arr[i];
    if (before.version !== expectedVersion) throw new TalentError('VERSION_CONFLICT');
    if (table === 'vacancies' && (before as unknown as Vacancy).status === 'archived') throw new TalentError('ARCHIVED_IMMUTABLE');
    const { id: _i, account_id: _a, created_at: _c, ...safe } = patch as Record<string, unknown>;
    const after = { ...before, ...safe, version: before.version + 1, updated_at: this.now().toISOString(), updated_by: actorId } as Tables[T];
    this.assertParents(table, after as unknown as Record<string, unknown>);
    arr[i] = this.clone(after);
    this.audit(table, before as unknown as Record<string, unknown>, after as unknown as Record<string, unknown>, actorId);
    return this.clone(after);
  }
  async timeline(accountId: string, entityId?: string): Promise<TimelineEvent[]> {
    return this.events.filter(e => e.account_id === accountId && (!entityId || e.entity_id === entityId)).map(e => this.clone(e)).reverse();
  }
  members: { account_id: string; user_id: string }[] = [];
  async assignMember(accountId: string, userId: string) {
    if (!this.rows.accounts.some(a => a.id === accountId)) throw new TalentError('NOT_FOUND');
    if (!this.members.some(m => m.account_id === accountId && m.user_id === userId)) this.members.push({ account_id: accountId, user_id: userId });
  }
  async memberAccounts(userId: string) { return this.members.filter(m => m.user_id === userId).map(m => m.account_id); }
  /** Mirrors the composite foreign keys (account_id, parent_id) of the migration. */
  private assertParents(table: TableName, r: Record<string, unknown>) {
    const acc = r.account_id as string;
    const has = (t: TableName, id: unknown) => id == null || (this.rows[t] as { id: string; account_id: string }[]).some(x => x.id === id && x.account_id === acc);
    if (table !== 'accounts' && !has('accounts', acc)) throw new TalentError('CROSS_ACCOUNT_REFERENCE');
    if (table === 'accounts' && r.account_id !== r.id) throw new TalentError('CROSS_ACCOUNT_REFERENCE');
    if (!has('diagnoses', r.diagnosis_id) || !has('contracts', r.contract_id) || !has('vacancies', r.vacancy_id)) throw new TalentError('CROSS_ACCOUNT_REFERENCE');
  }
  private audit(table: TableName, before: Record<string, unknown> | null, after: Record<string, unknown>, actor: string) {
    const { action, data } = auditAction(ENTITY_OF[table], before, after);
    this.events.push({ id: crypto.randomUUID(), account_id: after.account_id as string, entity: ENTITY_OF[table], entity_id: after.id as string, action, actor_id: actor, at: this.now().toISOString(), data });
  }
}

export type CreateVacancyInput = {
  title: unknown; operational_problem: unknown; seniority: unknown; location?: unknown; work_mode?: unknown;
  skills: unknown; responsibilities?: unknown; outcomes?: unknown; budget_min?: unknown; budget_max?: unknown;
  diagnosis_id?: unknown; contract_id?: unknown; exclusive?: unknown;
};

/** Application service: permissions, tenant scoping, validation and state guards. */
export class TalentCrm {
  store: TalentStore; actor: Actor; now: () => Date;
  constructor(store: TalentStore, actor: Actor, now: () => Date = () => new Date()) { this.store = store; this.actor = actor; this.now = now; }
  private scope(): readonly string[] | null { return this.actor.role === 'recruiter' ? this.actor.accounts : null; }
  private base(accountId: string, id = crypto.randomUUID()) {
    const t = this.now().toISOString();
    return { id, account_id: accountId, version: 1, created_at: t, updated_at: t, updated_by: this.actor.id };
  }
  private async mustGet<T extends TableName>(table: T, accountId: string, id: string): Promise<Tables[T]> {
    if (!canAccessAccount(this.actor, accountId)) throw new TalentError('FORBIDDEN');
    const row = await this.store.get(table, accountId, String(id));
    if (!row) throw new TalentError('NOT_FOUND', TABLES[table]);
    return row;
  }
  private uuid(v: unknown, field: string): string {
    const s = String(v ?? '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) throw new TalentError('INVALID_' + field.toUpperCase());
    return s;
  }

  /* accounts & leads */
  async listAccounts(filter: AccountFilter = {}) {
    assertCan(this.actor, 'account.read');
    return filterAccounts(await this.store.list('accounts', this.scope()), filter).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
  async createAccount(input: { name: unknown; industry?: unknown; size_band?: unknown; notes?: unknown; crm_ref?: string | null }) {
    assertCan(this.actor, 'account.create');
    const id = crypto.randomUUID();
    const row: TalentAccount = { ...this.base(id, id), name: text(input.name, 'name', 2, 160), status: 'lead', industry: optionalText(input.industry, 'industry', 80), size_band: optionalText(input.size_band, 'size_band', 40), owner_id: this.actor.id, crm_ref: input.crm_ref ?? null, notes: optionalText(input.notes, 'notes', 1000) };
    return this.store.insert('accounts', row);
  }
  async setAccountStatus(accountId: string, to: unknown, version: number) {
    const target = oneOf(to, ACCOUNT_STATUSES, 'status') as AccountStatus;
    assertCan(this.actor, target === 'archived' ? 'account.archive' : 'account.update', accountId);
    const acc = await this.mustGet('accounts', accountId, accountId);
    if (!canTransitionAccount(acc.status, target)) throw new TalentError('INVALID_TRANSITION', `${acc.status}->${target}`);
    if (target === 'archived') {
      const vacancies = await this.store.list('vacancies', [accountId]);
      if (vacancies.some(v => !['filled', 'cancelled', 'archived'].includes(v.status))) throw new TalentError('OPEN_VACANCIES');
    }
    return this.store.update('accounts', accountId, accountId, version, { status: target }, this.actor.id);
  }
  async assignRecruiter(accountId: string, userId: unknown) {
    assertCan(this.actor, 'account.update', accountId);
    await this.mustGet('accounts', accountId, accountId);
    await this.store.assignMember(accountId, this.uuid(userId, 'user_id'));
  }
  async accountBundle(accountId: string) {
    assertCan(this.actor, 'account.read', accountId);
    const account = await this.mustGet('accounts', accountId, accountId);
    const s = [accountId];
    const [diagnoses, contracts, vacancies, candidates, work_logs, timeline] = await Promise.all([
      this.store.list('diagnoses', s), this.store.list('contracts', s), this.store.list('vacancies', s),
      this.store.list('candidates', s), this.store.list('work_logs', s), this.store.timeline(accountId)]);
    const report = accountReport(vacancies, candidates, work_logs, this.now());
    return { account, diagnoses, contracts, vacancies, candidates, work_logs, timeline, report };
  }

  /* diagnosis */
  async addDiagnosis(accountId: string, input: { problem: unknown; impact: unknown; urgency: unknown; current_team?: unknown; constraints?: unknown }) {
    assertCan(this.actor, 'diagnosis.write', accountId);
    const acc = await this.mustGet('accounts', accountId, accountId);
    if (acc.status === 'archived') throw new TalentError('ACCOUNT_NOT_OPERABLE');
    const row: Diagnosis = { ...this.base(accountId), problem: text(input.problem, 'problem', 10, 2000), impact: text(input.impact, 'impact', 5, 1000), urgency: intIn(input.urgency, 'urgency', 1, 5), current_team: optionalText(input.current_team, 'current_team', 500), constraints: optionalText(input.constraints, 'constraints', 1000) };
    return this.store.insert('diagnoses', row);
  }

  /* service contracts (Essential/Professional/Executive/RPO) */
  async createContract(accountId: string, input: { tier: unknown; exclusive?: unknown; max_active?: unknown; fee?: unknown; starts_on: unknown; ends_on?: unknown }) {
    assertCan(this.actor, 'contract.write', accountId);
    const acc = await this.mustGet('accounts', accountId, accountId);
    if (acc.status === 'archived') throw new TalentError('ACCOUNT_NOT_OPERABLE');
    const tier = oneOf(input.tier, SERVICE_TIERS, 'tier');
    const maxRaw = String(input.max_active ?? '').trim();
    const policy = validateContract(tier, input.exclusive === true || input.exclusive === 'on' || input.exclusive === '1', maxRaw ? intIn(maxRaw, 'max_active', 1, 50) : null);
    const starts = isoDate(input.starts_on, 'starts_on');
    const ends = String(input.ends_on ?? '').trim() ? isoDate(input.ends_on, 'ends_on') : null;
    if (ends && ends < starts) throw new TalentError('INVALID_CONTRACT_DATES');
    const existing = await this.store.list('contracts', [accountId]);
    if (existing.some(c => c.status === 'active' && c.tier === tier)) throw new TalentError('ACTIVE_CONTRACT_EXISTS');
    const row: ServiceContract = { ...this.base(accountId), tier, ...policy, fee_cents: moneyCents(input.fee, 'fee') ?? 0, starts_on: starts, ends_on: ends, status: 'active' };
    return this.store.insert('contracts', row);
  }
  async endContract(accountId: string, id: string, version: number) {
    assertCan(this.actor, 'contract.write', accountId);
    const c = await this.mustGet('contracts', accountId, id);
    if (c.status !== 'active') throw new TalentError('INVALID_TRANSITION');
    const vac = await this.store.list('vacancies', [accountId]);
    if (vac.some(v => v.contract_id === id && isActiveVacancy(v))) throw new TalentError('CONTRACT_HAS_ACTIVE_VACANCIES');
    return this.store.update('contracts', accountId, id, version, { status: 'ended', ends_on: c.ends_on ?? this.now().toISOString().slice(0, 10) }, this.actor.id);
  }

  /* vacancies · Vacancy Architect */
  async createVacancyFromProblem(accountId: string, input: CreateVacancyInput) {
    assertCan(this.actor, 'vacancy.write', accountId);
    const acc = await this.mustGet('accounts', accountId, accountId);
    if (acc.status === 'archived' || acc.status === 'paused') throw new TalentError('ACCOUNT_NOT_OPERABLE');
    const diagnosisId = String(input.diagnosis_id ?? '').trim() ? this.uuid(input.diagnosis_id, 'diagnosis_id') : null;
    const diagnosis = diagnosisId ? await this.mustGet('diagnoses', accountId, diagnosisId) : null;
    const contractId = String(input.contract_id ?? '').trim() ? this.uuid(input.contract_id, 'contract_id') : null;
    const contract = contractId ? await this.mustGet('contracts', accountId, contractId) : null;
    const exclusive = input.exclusive === true || input.exclusive === 'on' || input.exclusive === '1';
    if (exclusive && contract && !contract.exclusive) throw new TalentError('EXCLUSIVE_NOT_CONTRACTED');
    const requirements = { skills: parseSkills(input.skills), responsibilities: list(input.responsibilities, 'responsibilities', 15), outcomes: list(input.outcomes, 'outcomes', 10) };
    if (!requirements.skills.length) throw new TalentError('SKILLS_REQUIRED');
    const budget_min_cents = moneyCents(input.budget_min, 'budget_min'), budget_max_cents = moneyCents(input.budget_max, 'budget_max');
    validateBudget(budget_min_cents, budget_max_cents);
    const title = text(input.title, 'title', 3, 120), operational_problem = text(String(input.operational_problem ?? '').trim() || diagnosis?.problem, 'operational_problem', 10, 2000), seniority = text(input.seniority, 'seniority', 2, 40);
    const { profile, scorecard } = architectVacancy({ title, operational_problem, seniority, requirements, diagnosis });
    const row: Vacancy = {
      ...this.base(accountId), diagnosis_id: diagnosisId, contract_id: contractId, title, operational_problem, seniority,
      location: optionalText(input.location, 'location', 120), work_mode: oneOf(input.work_mode || 'hybrid', ['onsite', 'hybrid', 'remote'] as const, 'work_mode'),
      status: 'draft', exclusive, budget_min_cents, budget_max_cents, requirements, profile, scorecard, pipeline: DEFAULT_STAGES(),
      opened_at: null, closed_at: null, archived_at: null, recruiter_id: this.actor.role === 'recruiter' ? this.actor.id : null, status_reason: null,
    } as Vacancy;
    return this.store.insert('vacancies', row);
  }
  async listVacancies(filter: VacancyFilter = {}) {
    assertCan(this.actor, 'account.read');
    const [rows, contracts] = await Promise.all([this.store.list('vacancies', this.scope()), this.store.list('contracts', this.scope())]);
    return filterVacancies(rows, contracts, filter).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
  async vacancyBundle(accountId: string, id: string) {
    assertCan(this.actor, 'account.read', accountId);
    const vacancy = await this.mustGet('vacancies', accountId, id);
    const account = await this.mustGet('accounts', accountId, accountId);
    const [contracts, candidates, logs, timeline] = await Promise.all([this.store.list('contracts', [accountId]), this.store.list('candidates', [accountId]), this.store.list('work_logs', [accountId]), this.store.timeline(accountId, id)]);
    const contract = contracts.find(c => c.id === vacancy.contract_id) ?? null;
    const mine = candidates.filter(c => c.vacancy_id === id);
    return { account, vacancy, contract, contracts, candidates: mine, sla: mine.map(c => candidateSla(vacancy, c, this.now())), shortlist: shortlistSla(vacancy, contract, mine, this.now()), logs: logs.filter(l => l.vacancy_id === id), timeline };
  }
  private async editable(accountId: string, id: string) {
    assertCan(this.actor, 'vacancy.write', accountId);
    const v = await this.mustGet('vacancies', accountId, id);
    if (!isEditableVacancy(v)) throw new TalentError('VACANCY_LOCKED', v.status);
    return v;
  }
  async updateVacancyBasics(accountId: string, id: string, version: number, input: { title?: unknown; budget_min?: unknown; budget_max?: unknown; skills?: unknown; contract_id?: unknown; exclusive?: unknown }) {
    const v = await this.editable(accountId, id);
    const patch: Partial<Vacancy> = {};
    if (input.title !== undefined) patch.title = text(input.title, 'title', 3, 120);
    if (input.budget_min !== undefined || input.budget_max !== undefined) {
      patch.budget_min_cents = moneyCents(input.budget_min, 'budget_min'); patch.budget_max_cents = moneyCents(input.budget_max, 'budget_max');
      validateBudget(patch.budget_min_cents, patch.budget_max_cents);
    }
    if (input.skills !== undefined) { const skills = parseSkills(input.skills); if (!skills.length) throw new TalentError('SKILLS_REQUIRED'); patch.requirements = { ...v.requirements, skills }; }
    if (input.contract_id !== undefined) {
      const cid = String(input.contract_id ?? '').trim() ? this.uuid(input.contract_id, 'contract_id') : null;
      if (cid) await this.mustGet('contracts', accountId, cid);
      if (isActiveVacancy(v) && cid !== v.contract_id) throw new TalentError('CONTRACT_LOCKED_WHILE_ACTIVE');
      patch.contract_id = cid;
    }
    if (input.exclusive !== undefined) patch.exclusive = input.exclusive === true || input.exclusive === 'on' || input.exclusive === '1';
    return this.store.update('vacancies', accountId, id, version, patch, this.actor.id);
  }
  async editProfile(accountId: string, id: string, version: number, profile: Profile, scorecard: Competency[]) {
    await this.editable(accountId, id);
    return this.store.update('vacancies', accountId, id, version, { profile: validateProfile(profile), scorecard: validateScorecard(scorecard) }, this.actor.id);
  }
  async regenerateProfile(accountId: string, id: string, version: number) {
    const v = await this.editable(accountId, id);
    const diagnosis = v.diagnosis_id ? await this.store.get('diagnoses', accountId, v.diagnosis_id) : null;
    const { profile, scorecard } = architectVacancy({ ...v, diagnosis });
    return this.store.update('vacancies', accountId, id, version, { profile, scorecard }, this.actor.id);
  }
  async setPipeline(accountId: string, id: string, version: number, stages: StageDef[]) {
    const v = await this.editable(accountId, id);
    const pipeline = validatePipeline(stages);
    const candidates = (await this.store.list('candidates', [accountId])).filter(c => c.vacancy_id === id && c.status === 'active');
    if (candidates.some(c => !pipeline.some(s => s.key === c.stage))) throw new TalentError('STAGE_IN_USE');
    void v;
    return this.store.update('vacancies', accountId, id, version, { pipeline }, this.actor.id);
  }
  async transitionVacancy(accountId: string, id: string, version: number, to: unknown, reason?: unknown) {
    const target = oneOf(to, VACANCY_STATUSES, 'status') as VacancyStatus;
    assertCan(this.actor, target === 'archived' ? 'vacancy.archive' : target === 'approved' ? 'vacancy.approve' : 'vacancy.write', accountId);
    const vacancy = await this.mustGet('vacancies', accountId, id);
    const account = await this.mustGet('accounts', accountId, accountId);
    const contract = vacancy.contract_id ? await this.store.get('contracts', accountId, vacancy.contract_id) : null;
    const all = await this.store.list('vacancies', [accountId]);
    const activeOnContract = all.filter(v => v.id !== id && v.contract_id && v.contract_id === vacancy.contract_id && isActiveVacancy(v)).length;
    const candidates = await this.store.list('candidates', [accountId]);
    const why = optionalText(reason, 'reason', 300);
    assertVacancyTransition({ vacancy, to: target, account, contract, activeOnContract, candidates, reason: why });
    const now = this.now().toISOString();
    const patch: Partial<Vacancy> = { status: target, status_reason: why } as Partial<Vacancy>;
    if (target === 'sourcing' && !vacancy.opened_at) patch.opened_at = now;
    if (target === 'filled' || target === 'cancelled') patch.closed_at = now;
    if (target === 'archived') patch.archived_at = now;
    return this.store.update('vacancies', accountId, id, version, patch, this.actor.id);
  }

  /* pipeline candidates */
  async addCandidate(accountId: string, vacancyId: string, input: { display_name: unknown }) {
    assertCan(this.actor, 'pipeline.write', accountId);
    const v = await this.mustGet('vacancies', accountId, vacancyId);
    if (!['sourcing', 'interviewing', 'offer'].includes(v.status)) throw new TalentError('VACANCY_NOT_RECRUITING');
    const row: Candidate = { ...this.base(accountId), vacancy_id: vacancyId, display_name: text(input.display_name, 'display_name', 2, 120), stage: v.pipeline[0].key, stage_entered_at: this.now().toISOString(), status: 'active' };
    return this.store.insert('candidates', row);
  }
  async moveCandidate(accountId: string, id: string, version: number, input: { stage?: unknown; status?: unknown }) {
    assertCan(this.actor, 'pipeline.write', accountId);
    const c = await this.mustGet('candidates', accountId, id);
    const v = await this.mustGet('vacancies', accountId, c.vacancy_id);
    if (!['sourcing', 'interviewing', 'offer'].includes(v.status)) throw new TalentError('VACANCY_NOT_RECRUITING');
    if (c.status !== 'active') throw new TalentError('CANDIDATE_CLOSED');
    const patch: Partial<Candidate> = {};
    if (input.stage !== undefined && String(input.stage) !== c.stage) {
      const stage = oneOf(input.stage, v.pipeline.map(s => s.key), 'stage');
      patch.stage = stage; patch.stage_entered_at = this.now().toISOString();
    }
    if (input.status !== undefined && String(input.status) !== 'active') {
      const status = oneOf(input.status, CANDIDATE_STATUSES, 'candidate_status') as CandidateStatus;
      if (status === 'hired' && (patch.stage ?? c.stage) !== v.pipeline[v.pipeline.length - 1].key) throw new TalentError('HIRE_FROM_LAST_STAGE_ONLY');
      patch.status = status;
    }
    if (!Object.keys(patch).length) throw new TalentError('NO_CHANGE');
    return this.store.update('candidates', accountId, id, version, patch, this.actor.id);
  }

  /* operational time / cost */
  async logWork(accountId: string, vacancyId: string, input: { kind: unknown; minutes: unknown; cost?: unknown; logged_on?: unknown }) {
    assertCan(this.actor, 'worklog.write', accountId);
    const v = await this.mustGet('vacancies', accountId, vacancyId);
    if (v.status === 'archived') throw new TalentError('ARCHIVED_IMMUTABLE');
    const row: WorkLog = { ...this.base(accountId), vacancy_id: vacancyId, kind: oneOf(input.kind, WORK_KINDS, 'kind'), minutes: intIn(input.minutes, 'minutes', 1, 1440), cost_cents: moneyCents(input.cost, 'cost') ?? 0, logged_on: String(input.logged_on ?? '').trim() ? isoDate(input.logged_on, 'logged_on') : this.now().toISOString().slice(0, 10) };
    return this.store.insert('work_logs', row);
  }
  async report(accountId?: string) {
    assertCan(this.actor, 'report.read', accountId);
    const scope = accountId ? [accountId] : this.scope();
    const [v, c, l] = await Promise.all([this.store.list('vacancies', scope), this.store.list('candidates', scope), this.store.list('work_logs', scope)]);
    return accountReport(v, c, l, this.now());
  }
}
