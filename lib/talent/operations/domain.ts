import { TalentError, APPLICATION_STAGES, type TalentVacancy, type TalentActorRole } from '../core/index.ts';

// Front 02 policy; does not extend the shared 1.0.0 contract.
export type ClientScope = { organizationId: string; clientId: string };
export type Architect = {
  requirements: string[]; competencies: string[]; responsibilities: string[]; observableCriteria: string[];
};
export type VacancyDraft = { title: string; openings: number; salary_min_cents: number | null;
  salary_max_cents: number | null; currency: string };
export const OPERATIONS_PROPOSAL = 'talent.operations.proposal.v1' as const;
export function invalid(): never { throw new TalentError('TALENT_INVALID_INPUT'); }
export function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) invalid();
  return value;
}
export function version(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) invalid();
  return value as number;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown, max: number, min = 1): string {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) invalid();
  return value.trim();
}
function exactKeys(value: Record<string, unknown>, keys: string[]) {
  if (Object.keys(value).some(key => !keys.includes(key))) invalid();
}
export function parseDraft(input: unknown): VacancyDraft {
  const r = record(input);
  exactKeys(r, ['title', 'openings', 'salary_min_cents', 'salary_max_cents', 'currency']);
  const title = text(r.title, 160, 2), openings = r.openings;
  if (!Number.isInteger(openings) || (openings as number) < 1 || (openings as number) > 500) invalid();
  const cents = (v: unknown) => { if (v === null) return null; if (!Number.isSafeInteger(v) || (v as number) < 0) invalid(); return v as number; };
  const min = cents(r.salary_min_cents), max = cents(r.salary_max_cents);
  if (min !== null && max !== null && max < min) invalid();
  if (typeof r.currency !== 'string' || !/^[A-Z]{3}$/.test(r.currency)) invalid();
  return { title, openings: openings as number, salary_min_cents: min, salary_max_cents: max, currency: r.currency };
}
export function parseArchitect(input: unknown): Architect {
  const r = record(input), keys = ['requirements', 'competencies', 'responsibilities', 'observableCriteria'];
  exactKeys(r, keys);
  const list = (key: string) => {
    const values = r[key];
    if (!Array.isArray(values) || !values.length || values.length > 40) invalid();
    const items = values.map(v => text(v, 500));
    if (new Set(items).size !== items.length) invalid();
    return items;
  };
  return { requirements: list('requirements'), competencies: list('competencies'),
    responsibilities: list('responsibilities'), observableCriteria: list('observableCriteria') };
}
export function assertScope(scope: ClientScope, vacancy: Pick<TalentVacancy, 'organization_id' | 'client_id'>) {
  uuid(scope.organizationId); uuid(scope.clientId);
  if (vacancy.organization_id !== scope.organizationId || vacancy.client_id !== scope.clientId)
    throw new TalentError('TALENT_NOT_FOUND');
}
export function applicationStage(value: unknown) {
  if (typeof value !== 'string' || !(APPLICATION_STAGES as readonly string[]).includes(value)) invalid();
  return value as (typeof APPLICATION_STAGES)[number];
}
/** A platform job title never grants a Talent role. Only provisioned tenant roles count. */
export function operationalRole(role: TalentActorRole | null): 'recruiter' | 'owner' | null {
  return role === 'recruiter' || role === 'owner' ? role : null;
}
export type PublicationAuthorization = {
  organization_id: string; client_id: string; vacancy_id: string; vacancy_version: number;
  authorized_by: string; authorized_at: string; revoked_at: string | null;
};
/** Preliminary UI/server policy only; proposed SQL must enforce this atomically as well. */
export function hasPublicationAuthorization(scope: ClientScope, vacancy: TalentVacancy,
  approval: PublicationAuthorization | null, now = Date.now()): boolean {
  assertScope(scope, vacancy);
  return !!approval && vacancy.status === 'draft' && approval.organization_id === scope.organizationId &&
    approval.client_id === scope.clientId && approval.vacancy_id === vacancy.id &&
    approval.vacancy_version === vacancy.version && approval.revoked_at === null &&
    /^[0-9a-f-]{36}$/i.test(approval.authorized_by) &&
    Number.isFinite(Date.parse(approval.authorized_at)) && Date.parse(approval.authorized_at) <= now;
}
