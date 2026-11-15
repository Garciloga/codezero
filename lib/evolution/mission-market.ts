import type {CompetencyEvidence} from '../competency-matrix.ts';
import {isValidated} from '../validated-evidence.ts';
import {challengeError, challengeRpc, cleanChallengeText, decodeChallengeForm, type ChallengeAction, type ChallengeError, type SaveInput} from './challenge-bank.ts';

/**
 * Mercado interno de misiones (idea 1 de Danielo). Extends the Banco de retos instead of creating a second
 * challenge model: a mission is a challenge with application_mode='apply'. Internal to one organization and
 * never a job board. Storage, permissions and transitions are enforced in SQL
 * (migration 20261114120000, DRAFT); this module is the pure contract shared by the API route and the page.
 *
 * Three states are kept apart on purpose — activity is not demonstrated competence:
 *  - presented: a deliverable exists in the existing practice pipeline.
 *  - completed: a leader accepted the delivery as work. Writes NO evidence.
 *  - validated: the existing rule `isValidated` (human review by manager/admin, no critical errors) PLUS a
 *    mission-only floor: every scored competency must be >= MISSION_MIN_SCORE. The floor lives here only, by
 *    decision of Isaac: the shared rule, SkillProof (and its SQL mirror) and other modules are unchanged, so a
 *    review below the floor still counts in the history while the mission does not show as validated.
 */
/** Mission-only validation floor on the 0–4 scale (same value the review RPC uses for learning_evidence.completed). */
export const MISSION_MIN_SCORE = 3 as const;
export const MISSION_CONTRACT_VERSION = 1 as const;
/** Documented here, enforced in SQL (mission_active_count). The browser never decides this. */
export const MISSION_ACTIVE_LIMIT = 2 as const;
export const RUBRIC_CRITERIA = ['deliverable_quality', 'objective_met', 'competency_applied', 'demonstrated_impact', 'documentation_quality', 'verifiable_evidence'] as const;
export type RubricCriterion = typeof RUBRIC_CRITERIA[number];
/** Entitlement key of the module (included in the Enterprise base seat, see lib/commercial-catalog.ts). */
export const MISSION_ENTITLEMENT = 'internal_missions' as const;
export type MissionStage = 'not_started' | 'presented' | 'completed' | 'validated';
export type ApplicationStatus = 'pending' | 'selected' | 'declined' | 'withdrawn';
export type ApplicationMode = 'invite' | 'apply';
export type Application = {challenge_id: string; user_id: string; motivation: string; status: ApplicationStatus; created_at: string};

export type MissionAction =
  | {action: 'save'; organizationId: string; input: SaveInput; mode: ApplicationMode; context: string}
  | {action: 'open' | 'close'; organizationId: string; id: string; revision: number}
  | {action: 'apply'; organizationId: string; id: string; motivation: string}
  | {action: 'withdraw_application'; organizationId: string; id: string}
  | {action: 'decide'; organizationId: string; id: string; user: string; decision: 'select' | 'decline'}
  | {action: 'accept_delivery'; organizationId: string; id: string; user: string};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Decode a bounded form into one mission action; anything unexpected → null (400). */
export function decodeMissionForm(f: {get(k: string): unknown; getAll(k: string): unknown[]}): MissionAction | null {
  const organizationId = String(f.get('organization_id') ?? ''), action = String(f.get('action') ?? ''), id = String(f.get('id') ?? '');
  if (!UUID.test(organizationId)) return null;
  if (action === 'save') {
    const base = decodeChallengeForm(f);
    const mode = String(f.get('mode') ?? 'apply'), context = cleanChallengeText(f.get('context') ?? '', 0, 2000);
    if (!base || base.action !== 'save' || (mode !== 'invite' && mode !== 'apply') || context === null) return null;
    return {action: 'save', organizationId, input: base.input, mode, context};
  }
  if (action === 'open' || action === 'close') {
    const base = decodeChallengeForm(f);
    return base && (base.action === 'open' || base.action === 'close') ? {action: base.action, organizationId, id: base.id, revision: base.revision} : null;
  }
  if (!UUID.test(id)) return null;
  if (action === 'apply') {
    const motivation = cleanChallengeText(f.get('motivation'), 10, 500);
    return motivation === null ? null : {action, organizationId, id, motivation};
  }
  if (action === 'withdraw_application') return {action, organizationId, id};
  const user = String(f.get('user') ?? '');
  if (!UUID.test(user)) return null;
  if (action === 'decide') {
    const decision = String(f.get('decision'));
    return decision === 'select' || decision === 'decline' ? {action, organizationId, id, user, decision} : null;
  }
  if (action === 'accept_delivery') return {action, organizationId, id, user};
  return null;
}

/** RPC name + arguments; the actor always comes from the verified server session, never the form. */
export function missionRpc(actorId: string, a: MissionAction): {fn: string; args: Record<string, unknown>} {
  if (!UUID.test(actorId)) throw new Error('FORBIDDEN');
  switch (a.action) {
    case 'save': {
      const base = challengeRpc(actorId, {action: 'save', organizationId: a.organizationId, input: a.input} satisfies ChallengeAction);
      return {fn: base.fn, args: {...base.args, p_application_mode: a.mode, p_real_context: a.context}};
    }
    case 'open': case 'close': return challengeRpc(actorId, a);
    case 'apply': return {fn: 'apply_organization_challenge', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id, p_motivation: a.motivation}};
    case 'withdraw_application': return {fn: 'withdraw_organization_challenge_application', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id}};
    case 'decide': return {fn: 'decide_organization_challenge_application', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id, p_user: a.user, p_decision: a.decision}};
    case 'accept_delivery': return {fn: 'accept_mission_delivery', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id, p_user: a.user}};
  }
}

const MISSION_ERRORS = ['MISSION_NOT_ACCEPTING_APPLICATIONS', 'MISSION_ALREADY_PARTICIPATING', 'MISSION_ACTIVE_LIMIT', 'MISSION_TOO_MANY_APPLICATIONS', 'MISSION_ALREADY_APPLIED',
  'MISSION_APPLICATION_DECLINED', 'INVALID_MISSION_APPLICATION', 'INVALID_MISSION_TRANSITION', 'MISSION_MODE_LOCKED', 'INVALID_MISSION_INPUT', 'SELF_ACCEPT_FORBIDDEN',
  'MISSION_NO_DELIVERY', 'MISSION_ALREADY_ACCEPTED', 'MISSION_MODULE_NOT_INCLUDED'] as const;
export type MissionError = typeof MISSION_ERRORS[number] | ChallengeError;
export function missionError(message: unknown): MissionError {
  const m = String(message ?? '');
  return MISSION_ERRORS.find(k => m.includes(k)) ?? challengeError(m);
}
export const ALL_MISSION_ERRORS: readonly MissionError[] = [...MISSION_ERRORS, 'FORBIDDEN', 'NOT_FOUND', 'REVISION_CONFLICT', 'CHALLENGE_FULL', 'CHALLENGE_NOT_OPEN', 'CHALLENGE_CLOSED',
  'INVALID_CHALLENGE_TRANSITION', 'INVALID_CHALLENGE_ACTIVITY', 'INVALID_CHALLENGE_COMPETENCIES', 'INVALID_CHALLENGE_DUE', 'INVALID_CHALLENGE_INVITE', 'UNAVAILABLE'];

type SubmissionRow = {user_id: string; activity_key: string; created_at: string};
type HistoryRow = Pick<CompetencyEvidence, 'user_id' | 'activity_key' | 'review_source' | 'critical_errors' | 'observed_at' | 'competency_scores'>;
const after = (when: string, since: string | null) => since === null || (Date.parse(when) >= Date.parse(since));

/** Existing human-validation rule plus the mission-only floor. Empty or non-integer scores never pass. */
export function meetsMissionValidation(h: HistoryRow): boolean {
  const scores = Object.values(h.competency_scores ?? {});
  return isValidated(h as CompetencyEvidence) && scores.length > 0 && scores.every(s => Number.isInteger(s) && Number(s) >= MISSION_MIN_SCORE);
}

/**
 * Stage of one participant's mission. Only work done AFTER the assignment counts, so an older submission or
 * review of the same activity never makes a new mission look presented or validated. Highest stage wins.
 * Validation is decided by the LATEST human review since the assignment, so a later, lower re-evaluation
 * revokes an earlier validation and a later passing one restores it. Completed only needs the leader's acceptance.
 */
export function missionStage(i: {userId: string; activityKey: string; assignedAt: string | null; deliveryAcceptedAt: string | null;
  submissions: readonly SubmissionRow[]; history: readonly HistoryRow[]}): MissionStage {
  const human = i.history.filter(h => h.user_id === i.userId && h.activity_key === i.activityKey && after(h.observed_at, i.assignedAt)
    && (h.review_source === 'manager' || h.review_source === 'admin'));
  const latest = human.reduce<HistoryRow | null>((a, h) => (a === null || Date.parse(h.observed_at) >= Date.parse(a.observed_at) ? h : a), null);
  if (latest && meetsMissionValidation(latest)) return 'validated';
  if (i.deliveryAcceptedAt) return 'completed';
  return i.submissions.some(s => s.user_id === i.userId && s.activity_key === i.activityKey && after(s.created_at, i.assignedAt)) ? 'presented' : 'not_started';
}

/** Applicant counts for leaders; identities are visible only through RLS on the application rows. */
export function applicationSummary(challengeId: string, rows: readonly Application[]) {
  const mine = rows.filter(r => r.challenge_id === challengeId);
  const count = (s: ApplicationStatus) => mine.filter(r => r.status === s).length;
  return {pending: count('pending'), selected: count('selected'), declined: count('declined'), withdrawn: count('withdrawn')};
}

export type ApplyState = 'can_apply' | 'applied' | 'participating' | 'declined' | 'not_available';
/** UI hint only. The database is the authority (SQL re-checks role, mode, cap and duplicates). */
export function applyState(i: {role: string; mode: ApplicationMode; challengeStatus: string; participates: boolean; application: ApplicationStatus | null}): ApplyState {
  if (i.role !== 'learner' || i.mode !== 'apply' || i.challengeStatus !== 'open') return 'not_available';
  if (i.participates) return 'participating';
  if (i.application === 'pending' || i.application === 'selected') return 'applied';
  if (i.application === 'declined') return 'declined';
  return 'can_apply';
}

export function internalMissionsEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_INTERNAL_MISSIONS === '1';
}
