/**
 * Talent contract · CRM de selección, Vacancy Architect y RPO (talent-02).
 * Every persisted row is owned by exactly one talent client account (`account_id`).
 * No type here references global CRM entities: the existing CRM is reached through adapters only.
 */
export const TALENT_CONTRACT_VERSION = 1;

export const ACCOUNT_STATUSES = ['lead', 'qualified', 'client', 'paused', 'archived'] as const;
export type AccountStatus = typeof ACCOUNT_STATUSES[number];
export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  lead: 'Lead', qualified: 'Calificado', client: 'Cliente', paused: 'En pausa', archived: 'Archivado',
};
export const ACCOUNT_TRANSITIONS: Record<AccountStatus, readonly AccountStatus[]> = {
  lead: ['qualified', 'archived'],
  qualified: ['client', 'lead', 'archived'],
  client: ['paused', 'archived'],
  paused: ['client', 'archived'],
  archived: [],
};

export const VACANCY_STATUSES = ['draft', 'intake_review', 'approved', 'sourcing', 'interviewing', 'offer', 'on_hold', 'filled', 'cancelled', 'archived'] as const;
export type VacancyStatus = typeof VACANCY_STATUSES[number];
export const VACANCY_STATUS_LABELS: Record<VacancyStatus, string> = {
  draft: 'Borrador', intake_review: 'Revisión de intake', approved: 'Aprobada', sourcing: 'Búsqueda',
  interviewing: 'Entrevistas', offer: 'Oferta', on_hold: 'En pausa', filled: 'Cubierta', cancelled: 'Cancelada', archived: 'Archivada',
};
/** Allowed transitions. Archived is terminal and only reachable from closed states (safe archive). */
export const VACANCY_TRANSITIONS: Record<VacancyStatus, readonly VacancyStatus[]> = {
  draft: ['intake_review', 'cancelled'],
  intake_review: ['approved', 'draft', 'cancelled'],
  approved: ['sourcing', 'on_hold', 'cancelled'],
  sourcing: ['interviewing', 'on_hold', 'cancelled'],
  interviewing: ['offer', 'sourcing', 'on_hold', 'cancelled'],
  offer: ['filled', 'interviewing', 'cancelled'],
  on_hold: ['approved', 'sourcing', 'interviewing', 'cancelled'],
  filled: ['archived'],
  cancelled: ['archived'],
  archived: [],
};
/** States that consume service capacity. */
export const ACTIVE_VACANCY_STATUSES: readonly VacancyStatus[] = ['approved', 'sourcing', 'interviewing', 'offer', 'on_hold'];
/** States where the profile and scorecard can still be edited. */
export const EDITABLE_VACANCY_STATUSES: readonly VacancyStatus[] = ['draft', 'intake_review', 'approved', 'on_hold'];

export const SERVICE_TIERS = ['essential', 'professional', 'executive', 'rpo'] as const;
export type ServiceTier = typeof SERVICE_TIERS[number];
export const SERVICE_TIER_LABELS: Record<ServiceTier, string> = {
  essential: 'Essential', professional: 'Professional', executive: 'Executive', rpo: 'RPO',
};
export type TierPolicy = { maxActiveVacancies: number | null; allowsExclusive: boolean; shortlistSlaDays: number; description: string };
/** Capacity limits per tier. RPO capacity comes from the contract itself (max_active_vacancies). */
export const TIER_POLICIES: Record<ServiceTier, TierPolicy> = {
  essential: { maxActiveVacancies: 1, allowsExclusive: false, shortlistSlaDays: 10, description: 'Una vacante activa, búsqueda no exclusiva.' },
  professional: { maxActiveVacancies: 3, allowsExclusive: true, shortlistSlaDays: 7, description: 'Hasta tres vacantes activas, búsqueda exclusiva opcional.' },
  executive: { maxActiveVacancies: 2, allowsExclusive: true, shortlistSlaDays: 14, description: 'Hasta dos búsquedas directivas, exclusivas por defecto.' },
  rpo: { maxActiveVacancies: null, allowsExclusive: true, shortlistSlaDays: 7, description: 'Operación dedicada con límite de capacidad contratado.' },
};
export const RPO_MAX_CAPACITY = 50;

export const CANDIDATE_STATUSES = ['active', 'hired', 'rejected', 'withdrawn'] as const;
export type CandidateStatus = typeof CANDIDATE_STATUSES[number];

export const WORK_KINDS = ['intake', 'sourcing', 'screening', 'interview', 'client_meeting', 'admin'] as const;
export type WorkKind = typeof WORK_KINDS[number];

export type StageDef = { key: string; label: string; sla_days: number };
export const DEFAULT_PIPELINE: readonly StageDef[] = [
  { key: 'sourced', label: 'Identificado', sla_days: 3 },
  { key: 'screening', label: 'Filtro', sla_days: 4 },
  { key: 'client_interview', label: 'Entrevista cliente', sla_days: 7 },
  { key: 'final', label: 'Final', sla_days: 5 },
  { key: 'offer', label: 'Oferta', sla_days: 5 },
];

export type Skill = { name: string; level: number; required: boolean };
export type Requirements = { skills: Skill[]; responsibilities: string[]; outcomes: string[] };
export type Profile = { summary: string; mission: string; responsibilities: string[]; outcomes_90d: string[]; must_have: string[]; nice_to_have: string[] };
export type Competency = { competency: string; weight: number; description: string; indicators: string[] };

type Base = { id: string; account_id: string; version: number; created_at: string; updated_at: string; updated_by: string };
export type TalentAccount = Base & {
  name: string; status: AccountStatus; industry: string | null; size_band: string | null;
  owner_id: string; crm_ref: string | null; notes: string | null;
};
export type Diagnosis = Base & {
  problem: string; impact: string; urgency: number; current_team: string | null; constraints: string | null;
};
export type ServiceContract = Base & {
  tier: ServiceTier; exclusive: boolean; max_active_vacancies: number; fee_cents: number;
  starts_on: string; ends_on: string | null; status: 'active' | 'ended';
};
export type Vacancy = Base & {
  diagnosis_id: string | null; contract_id: string | null; title: string; operational_problem: string;
  seniority: string; location: string | null; work_mode: 'onsite' | 'hybrid' | 'remote';
  status: VacancyStatus; exclusive: boolean; budget_min_cents: number | null; budget_max_cents: number | null;
  requirements: Requirements; profile: Profile | null; scorecard: Competency[]; pipeline: StageDef[];
  opened_at: string | null; closed_at: string | null; archived_at: string | null; recruiter_id: string | null; status_reason: string | null;
};
export type Candidate = Base & {
  vacancy_id: string; display_name: string; stage: string; stage_entered_at: string; status: CandidateStatus;
};
export type WorkLog = Base & {
  vacancy_id: string; kind: WorkKind; minutes: number; cost_cents: number; logged_on: string;
};
export type TimelineEvent = {
  id: string; account_id: string; entity: string; entity_id: string; action: string;
  actor_id: string; at: string; data: Record<string, unknown>;
};

export type Tables = {
  accounts: TalentAccount; diagnoses: Diagnosis; contracts: ServiceContract;
  vacancies: Vacancy; candidates: Candidate; work_logs: WorkLog;
};
export type TableName = keyof Tables;
/** Physical table names of the talent contract (supabase/migrations/*_talent_crm_vacancies.sql). */
export const TABLES: Record<TableName, string> = {
  accounts: 'talent_accounts', diagnoses: 'talent_diagnoses', contracts: 'talent_service_contracts',
  vacancies: 'talent_vacancies', candidates: 'talent_candidates', work_logs: 'talent_work_logs',
};

export const STAFF_ROLES = ['owner', 'admin', 'recruiter'] as const;
export type StaffRole = typeof STAFF_ROLES[number];
/** `accounts` is the explicit assignment list. Owners/admins operate across clients; recruiters only on assigned ones. */
export type Actor = { id: string; role: StaffRole; accounts: readonly string[] };

export class TalentError extends Error {
  code: string;
  constructor(code: string, message?: string) { super(message ?? code); this.code = code; this.name = 'TalentError'; }
}
