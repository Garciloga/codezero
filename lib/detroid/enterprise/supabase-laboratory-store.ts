import type {TeamAggregate, TeamJournalRepository, TeamScope} from './team-simulation.ts';
import type {EvaluationJournal, EvaluationRepository} from './evaluation.ts';
import type {SealedTeamReviewFacts, SealedTeamReviewSource} from './team-recommendations.ts';

/**
 * Durable adapters over supabase/drafts/2026-10/20261027220000_detroid_laboratory_rls_draft.sql.
 *
 * The client MUST be created with the signed-in user's JWT (never service_role), so that
 * auth.uid() in SQL is the actor and RLS applies. Server handlers should wrap this module
 * behind `import 'server-only'` (kept out of here so node:test can exercise it).
 *
 * Pattern: read current state under RLS -> run the existing pure service step -> submit the
 * result to an RPC that re-authorizes under a row lock, compare-and-swaps the revision,
 * enforces the state machine and appends audit atomically. A stale read loses the CAS.
 */
export type LaboratoryDbError = {code?: string; message?: string} | null;
export interface LaboratoryDbClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{data: unknown; error: LaboratoryDbError}>;
  from(table: string): {
    select(columns: string): {
      eq(column: string, value: string): any;
    };
  };
}

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const KNOWN = new Set([
  'NOT_FOUND', 'REVISION_CONFLICT', 'IDEMPOTENCY_CONFLICT', 'INVALID_TEAM_TRANSITION', 'TEAM_ASSIGNMENT_EXISTS',
  'COHORT_SEALED', 'INCONSISTENT_TEAM_AGGREGATE', 'EVALUATION_REVIEW_DENIED', 'EVALUATION_ALREADY_SUBMITTED',
  'INVALID_TEAM_REQUEST', 'INVALID_EVALUATION_REQUEST', 'INVALID_REVIEW_REQUEST',
]);
function fail(code: string): never { throw new Error(code); }
/** Map DB errors to service codes without leaking SQL text; unknown errors fail closed. */
function dbError(error: NonNullable<LaboratoryDbError>, fallback: string): never {
  const named = [...KNOWN].find(code => typeof error.message === 'string' && error.message.includes(code));
  if (named) fail(named);
  if (error.code === '42501') fail('NOT_FOUND');
  fail(fallback);
}
function assertScope(scope: TeamScope): void {
  if (!scope || !ID.test(scope.organizationId) || !ID.test(scope.teamId) || !ID.test(scope.assignmentId)) fail('INVALID_TEAM_SCOPE');
}
async function readRow<T>(db: LaboratoryDbClient, table: string, column: string, scope: TeamScope, fallback: string): Promise<T | null> {
  const {data, error} = await db.from(table).select(column)
    .eq('organization_id', scope.organizationId).eq('team_id', scope.teamId).eq('assignment_id', scope.assignmentId)
    .maybeSingle();
  if (error) dbError(error, fallback);
  if (data === null || data === undefined) return null; // RLS-hidden and missing look the same
  const value = (data as Record<string, unknown>)[column];
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(fallback);
  const row = value as {organizationId?: unknown; teamId?: unknown; assignmentId?: unknown};
  // Never trust stored JSON to carry its own tenancy: it must match the keyed row.
  if (row.organizationId !== scope.organizationId || row.teamId !== scope.teamId || row.assignmentId !== scope.assignmentId) fail(fallback);
  return structuredClone(value) as T;
}
type Step = {revision: number; requestId: string; fingerprint: string};
/** The single new audit event the pure service appended, and its idempotency fingerprint. */
function newStep(current: {revision: number} | null, next: {revision: number; audit: {sequence: number; requestId: string}[];
  requests: Record<string, {fingerprint: string}>}, fallback: string): Step | null {
  const before = current?.revision ?? 0;
  if (!next || !Number.isSafeInteger(next.revision) || !Array.isArray(next.audit)) fail(fallback);
  if (next.revision === before) return null; // idempotent replay: nothing to write
  if (next.revision !== before + 1 || next.audit.length === 0) fail(fallback);
  const last = next.audit[next.audit.length - 1];
  const prior = next.requests && Object.hasOwn(next.requests, last.requestId) ? next.requests[last.requestId] : null;
  if (!last || last.sequence !== next.revision || !ID.test(last.requestId) || !prior ||
    typeof prior.fingerprint !== 'string') fail(fallback);
  return {revision: next.revision, requestId: last.requestId, fingerprint: prior.fingerprint};
}
async function callRevision(db: LaboratoryDbClient, fn: string, args: Record<string, unknown>, expected: number, fallback: string): Promise<void> {
  const {data, error} = await db.rpc(fn, args);
  if (error) dbError(error, fallback);
  // The DB must have produced exactly the revision the service computed (or replayed it).
  if (data !== expected) fail(fallback);
}

export function supabaseTeamJournalRepository(db: LaboratoryDbClient): TeamJournalRepository {
  const FALLBACK = 'TEAM_STORE_UNAVAILABLE';
  return {
    read: scope => { assertScope(scope); return readRow<TeamAggregate>(db, 'detroid_team_assignments', 'aggregate', scope, FALLBACK); },
    async transaction<T>(scope: TeamScope, work: (current: TeamAggregate | null) => Promise<{next: TeamAggregate; result: T}>): Promise<T> {
      assertScope(scope);
      const current = await readRow<TeamAggregate>(db, 'detroid_team_assignments', 'aggregate', scope, FALLBACK);
      const {next, result} = await work(current ? structuredClone(current) : null);
      const step = newStep(current, next, FALLBACK);
      if (!step) return result;
      const audit = next.audit[next.audit.length - 1];
      if (next.organizationId !== scope.organizationId || next.teamId !== scope.teamId || next.assignmentId !== scope.assignmentId) fail(FALLBACK);
      await callRevision(db, 'detroid_apply_team_command', {
        p_org: scope.organizationId, p_team: scope.teamId, p_assignment: scope.assignmentId, p_action: audit.action,
        p_expected_revision: step.revision - 1, p_request_id: step.requestId, p_fingerprint: step.fingerprint,
        p_seats: audit.action === 'create' ? next.seats.map(seat => seat.userId) : null, p_next: next,
      }, step.revision, FALLBACK);
      return result;
    },
  };
}

export function supabaseEvaluationRepository(db: LaboratoryDbClient): EvaluationRepository {
  const FALLBACK = 'EVALUATION_STORE_UNAVAILABLE';
  return {
    read: scope => { assertScope(scope); return readRow<EvaluationJournal>(db, 'detroid_evaluation_journals', 'journal', scope, FALLBACK); },
    async transaction<T>(scope: TeamScope, work: (current: EvaluationJournal | null) => Promise<{next: EvaluationJournal; receipt: T}>): Promise<T> {
      assertScope(scope);
      const current = await readRow<EvaluationJournal>(db, 'detroid_evaluation_journals', 'journal', scope, FALLBACK);
      const {next, receipt} = await work(current ? structuredClone(current) : null);
      const step = newStep(current, next, FALLBACK);
      if (!step) return receipt;
      const event = next.audit[next.audit.length - 1];
      const common = {p_org: scope.organizationId, p_team: scope.teamId, p_assignment: scope.assignmentId,
        p_expected_revision: step.revision - 1, p_request_id: step.requestId, p_fingerprint: step.fingerprint, p_next: next};
      if (event.action === 'submit') await callRevision(db, 'detroid_submit_evaluation', common, step.revision, FALLBACK);
      else if (event.action === 'review')
        await callRevision(db, 'detroid_record_evaluation_review', {...common, p_participant: event.participantId}, step.revision, FALLBACK);
      else fail(FALLBACK);
      return receipt;
    },
  };
}

export function supabaseSealedTeamReviewSource(db: LaboratoryDbClient): SealedTeamReviewSource {
  return {
    async getSealedTeamReviews(organizationId, teamId, cohortMonth) {
      const {data, error} = await db.rpc('detroid_sealed_team_reviews', {p_org: organizationId, p_team: teamId, p_month: cohortMonth});
      if (error) dbError(error, 'TEAM_RECOMMENDATIONS_UNAVAILABLE');
      if (data === null || data === undefined) return null;
      // Shape and tenancy are re-validated by teamRecommendationProjection; this only rejects non-objects.
      if (typeof data !== 'object' || Array.isArray(data)) fail('TEAM_RECOMMENDATIONS_UNAVAILABLE');
      return data as SealedTeamReviewFacts;
    },
  };
}
