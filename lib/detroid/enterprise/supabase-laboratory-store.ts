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
  // RLS-hidden and missing look the same; stored JSON must carry the same tenancy as the row key.
  return checkStored<T>(data === null || data === undefined ? null : (data as Record<string, unknown>)[column], scope, fallback);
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

type Loader<T> = (scope: TeamScope) => Promise<T | null>;
type Writer = (fn: string, args: Record<string, unknown>, expected: number) => Promise<void>;
function checkStored<T>(value: unknown, scope: TeamScope, fallback: string): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' || Array.isArray(value)) fail(fallback);
  const row = value as {organizationId?: unknown; teamId?: unknown; assignmentId?: unknown};
  if (row.organizationId !== scope.organizationId || row.teamId !== scope.teamId || row.assignmentId !== scope.assignmentId) fail(fallback);
  return structuredClone(value) as T;
}
function teamRepository(load: Loader<TeamAggregate>, write: Writer, fnName: string): TeamJournalRepository {
  const FALLBACK = 'TEAM_STORE_UNAVAILABLE';
  return {
    read: scope => { assertScope(scope); return load(scope); },
    async transaction<T>(scope: TeamScope, work: (current: TeamAggregate | null) => Promise<{next: TeamAggregate; result: T}>): Promise<T> {
      assertScope(scope);
      const current = await load(scope);
      const {next, result} = await work(current ? structuredClone(current) : null);
      const step = newStep(current, next, FALLBACK);
      if (!step) return result;
      const audit = next.audit[next.audit.length - 1];
      if (next.organizationId !== scope.organizationId || next.teamId !== scope.teamId || next.assignmentId !== scope.assignmentId) fail(FALLBACK);
      await write(fnName, {
        p_org: scope.organizationId, p_team: scope.teamId, p_assignment: scope.assignmentId, p_action: audit.action,
        p_expected_revision: step.revision - 1, p_request_id: step.requestId, p_fingerprint: step.fingerprint,
        p_seats: audit.action === 'create' ? next.seats.map(seat => seat.userId) : null, p_next: next,
      }, step.revision);
      return result;
    },
  };
}
function evaluationRepository(load: Loader<EvaluationJournal>, write: Writer, fns: {submit: string; review: string | null}): EvaluationRepository {
  const FALLBACK = 'EVALUATION_STORE_UNAVAILABLE';
  return {
    read: scope => { assertScope(scope); return load(scope); },
    async transaction<T>(scope: TeamScope, work: (current: EvaluationJournal | null) => Promise<{next: EvaluationJournal; receipt: T}>): Promise<T> {
      assertScope(scope);
      const current = await load(scope);
      const {next, receipt} = await work(current ? structuredClone(current) : null);
      const step = newStep(current, next, FALLBACK);
      if (!step) return receipt;
      const event = next.audit[next.audit.length - 1];
      const common = {p_org: scope.organizationId, p_team: scope.teamId, p_assignment: scope.assignmentId,
        p_expected_revision: step.revision - 1, p_request_id: step.requestId, p_fingerprint: step.fingerprint, p_next: next};
      if (event.action === 'submit') await write(fns.submit, common, step.revision);
      else if (event.action === 'review' && fns.review) await write(fns.review, {...common, p_participant: event.participantId}, step.revision);
      else fail(FALLBACK);
      return receipt;
    },
  };
}

/** Lab/manager flows with the signed-in user's JWT (RLS applies). */
export function supabaseTeamJournalRepository(db: LaboratoryDbClient): TeamJournalRepository {
  const FALLBACK = 'TEAM_STORE_UNAVAILABLE';
  return teamRepository(scope => readRow<TeamAggregate>(db, 'detroid_team_assignments', 'aggregate', scope, FALLBACK),
    (fn, args, expected) => callRevision(db, fn, args, expected, FALLBACK), 'detroid_apply_team_command');
}
export function supabaseEvaluationRepository(db: LaboratoryDbClient): EvaluationRepository {
  const FALLBACK = 'EVALUATION_STORE_UNAVAILABLE';
  return evaluationRepository(scope => readRow<EvaluationJournal>(db, 'detroid_evaluation_journals', 'journal', scope, FALLBACK),
    (fn, args, expected) => callRevision(db, fn, args, expected, FALLBACK),
    {submit: 'detroid_submit_evaluation', review: 'detroid_record_evaluation_review'});
}

/**
 * Participant flows (decide, view, submit) — option 1, same convention as detroid_attempt_store.
 * `serviceDb` is a service_role client that MUST stay on the server; `actorId` MUST come from
 * getUser()/workspaceUser(), never from request JSON. SQL re-verifies every right of the actor.
 * The raw aggregate/journal returned here must only feed the service (learnerView), never the browser.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function serviceLoader<T>(db: LaboratoryDbClient, actorId: string, fn: string, fallback: string): Loader<T> {
  return async scope => {
    const {data, error} = await db.rpc(fn, {p_actor: actorId, p_org: scope.organizationId, p_team: scope.teamId, p_assignment: scope.assignmentId});
    if (error) dbError(error, fallback);
    return checkStored<T>(data, scope, fallback);
  };
}
function serviceWriter(db: LaboratoryDbClient, actorId: string, fallback: string): Writer {
  return (fn, args, expected) => callRevision(db, fn.replace(/^detroid_/, 'detroid_service_'), {p_actor: actorId, ...args}, expected, fallback);
}
export function supabaseParticipantTeamJournalRepository(serviceDb: LaboratoryDbClient, actorId: string): TeamJournalRepository {
  if (!UUID.test(actorId)) fail('INVALID_ACTOR');
  return teamRepository(serviceLoader<TeamAggregate>(serviceDb, actorId, 'detroid_service_read_team_assignment', 'TEAM_STORE_UNAVAILABLE'),
    serviceWriter(serviceDb, actorId, 'TEAM_STORE_UNAVAILABLE'), 'detroid_apply_team_command');
}
export function supabaseParticipantEvaluationRepository(serviceDb: LaboratoryDbClient, actorId: string): EvaluationRepository {
  if (!UUID.test(actorId)) fail('INVALID_ACTOR');
  // Reviews are a manager flow and stay on the JWT path; participants can only submit.
  return evaluationRepository(serviceLoader<EvaluationJournal>(serviceDb, actorId, 'detroid_service_read_evaluation', 'EVALUATION_STORE_UNAVAILABLE'),
    serviceWriter(serviceDb, actorId, 'EVALUATION_STORE_UNAVAILABLE'), {submit: 'detroid_submit_evaluation', review: null});
}
/** ClosedTeamAssignmentSource for the evaluation service on the participant path. */
export function supabaseParticipantAssignmentSource(serviceDb: LaboratoryDbClient, actorId: string): {read(scope: TeamScope): Promise<TeamAggregate | null>} {
  if (!UUID.test(actorId)) fail('INVALID_ACTOR');
  const load = serviceLoader<TeamAggregate>(serviceDb, actorId, 'detroid_service_read_team_assignment', 'TEAM_STORE_UNAVAILABLE');
  return {read: scope => { assertScope(scope); return load(scope); }};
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
