import { TalentError, TALENT_TABLES, talentErrorFromDb, type TalentApplication, type TalentVacancy,
  type TalentPermission, type MoveApplicationInput, type MoveApplicationResult } from '../core/index.ts';
import { applicationStage, assertScope, parseDraft, uuid, version, type ClientScope } from './domain.ts';

type Result<T> = { data: T | null; error: { message: string; code?: string } | null };
export interface OperationsRepository {
  client(scope: ClientScope): Promise<Result<{ id: string; status: string }>>;
  vacancy(scope: ClientScope, id: string): Promise<Result<TalentVacancy>>;
  candidate(organizationId: string, id: string): Promise<Result<{ id: string }>>;
  application(organizationId: string, id: string): Promise<Result<TalentApplication>>;
  insertDraft(scope: ClientScope, actor: string, draft: ReturnType<typeof parseDraft>): Promise<Result<TalentVacancy>>;
  updateDraft(scope: ClientScope, id: string, expectedVersion: number, draft: ReturnType<typeof parseDraft>): Promise<Result<TalentVacancy>>;
  insertApplication(scope: ClientScope, actor: string, vacancyId: string, candidateId: string): Promise<Result<TalentApplication>>;
}
export interface OperationsDependencies {
  authorize(org: string, permission: TalentPermission): Promise<{ userId: string }>;
  repository: OperationsRepository;
  move(org: string, input: MoveApplicationInput): Promise<MoveApplicationResult>;
}
function checked<T>(r: Result<T>): T {
  if (r.error) throw new TalentError(r.error.code === '23505' ? 'TALENT_IDEMPOTENCY_CONFLICT' : talentErrorFromDb(r.error.message));
  if (!r.data) throw new TalentError('TALENT_NOT_FOUND');
  return r.data;
}
/** Called only from a trusted server context, never with a browser-supplied repository. */
export function operations(deps: OperationsDependencies) {
  async function context(scope: ClientScope, permission: TalentPermission) {
    uuid(scope.organizationId); uuid(scope.clientId);
    const ctx = await deps.authorize(scope.organizationId, permission);
    const client = checked(await deps.repository.client(scope));
    if (client.status !== 'active') throw new TalentError('TALENT_FORBIDDEN');
    return ctx;
  }
  async function vacancy(scope: ClientScope, id: string) {
    const row = checked(await deps.repository.vacancy(scope, uuid(id)));
    assertScope(scope, row);
    return row;
  }
  return {
    async createDraft(scope: ClientScope, input: unknown) {
      const draft = parseDraft(input), ctx = await context(scope, 'vacancies.write');
      return checked(await deps.repository.insertDraft(scope, ctx.userId, draft));
    },
    async editDraft(scope: ClientScope, id: string, expectedVersion: number, input: unknown) {
      version(expectedVersion); const draft = parseDraft(input);
      await context(scope, 'vacancies.write');
      const row = await vacancy(scope, id);
      if (row.status !== 'draft') throw new TalentError('TALENT_INVALID_TRANSITION');
      if (row.version !== expectedVersion) throw new TalentError('TALENT_VERSION_CONFLICT');
      const result = await deps.repository.updateDraft(scope, id, expectedVersion, draft);
      if (!result.error && !result.data) throw new TalentError('TALENT_VERSION_CONFLICT');
      return checked(result);
    },
    async apply(scope: ClientScope, vacancyId: string, candidateId: string) {
      uuid(candidateId); const ctx = await context(scope, 'applications.create');
      const row = await vacancy(scope, vacancyId);
      // Existing candidate is mandatory. This front never creates a candidate or consent.
      checked(await deps.repository.candidate(scope.organizationId, candidateId));
      if (row.status !== 'open') throw new TalentError('TALENT_INVALID_TRANSITION');
      return checked(await deps.repository.insertApplication(scope, ctx.userId, row.id, candidateId));
    },
    async move(scope: ClientScope, input: MoveApplicationInput) {
      uuid(input.applicationId); uuid(input.requestId); version(input.expectedVersion); applicationStage(input.toStage);
      await context(scope, 'applications.move');
      const app = checked(await deps.repository.application(scope.organizationId, input.applicationId));
      if (app.organization_id !== scope.organizationId) throw new TalentError('TALENT_NOT_FOUND');
      await vacancy(scope, app.vacancy_id);
      // Do not check current version/stage here: the shared RPC handles replay BEFORE CAS.
      return deps.move(scope.organizationId, input);
    },
    async publish(scope: ClientScope, id: string): Promise<never> {
      await context(scope, 'vacancies.write'); await vacancy(scope, id);
      // v1.0.0 has no verifiable publication authority. Never infer it from owner/recruiter.
      throw new TalentError('TALENT_DISABLED');
    },
  };
}
export { TALENT_TABLES };
