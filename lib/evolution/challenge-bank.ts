import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';

/**
 * Garciloga Evolution · Frente 10 (Banco de retos). Pure contract shared by the API route and page.
 * Internal to one organization (never a public job board or recruitment flow). A challenge wraps
 * a published deliverable/project activity; submission, human review and canonical evidence go
 * through the existing practice pipeline, so SkillProof only sees person-validated evidence.
 * Storage, permissions and transitions are enforced in SQL (migration 20261103110000).
 */
export type ChallengeStatus = 'draft' | 'open' | 'closed';
export type ParticipantStatus = 'invited' | 'accepted' | 'declined' | 'withdrawn';
export type Challenge = {
  id: string; organization_id: string; title: string; brief: string; requirements: string; activity_key: string;
  competencies: CompetencyKey[]; max_participants: number; team_mode: boolean; status: ChallengeStatus; due_at: string | null; revision: number;
};
export const RECOGNITIONS = ['completed', 'quality_deliverable', 'collaboration', 'initiative'] as const;
export type Recognition = typeof RECOGNITIONS[number];
export type Participation = {challenge_id: string; user_id: string; team_label: string | null; status: ParticipantStatus; recognition?: Recognition | null};
export type SaveInput = {id: string | null; revision: number; title: string; brief: string; requirements: string; activity: string;
  competencies: CompetencyKey[]; max: number; teamMode: boolean; due: string | null};
export type ChallengeAction =
  | {action: 'save'; organizationId: string; input: SaveInput}
  | {action: 'open' | 'close'; organizationId: string; id: string; revision: number}
  | {action: 'invite'; organizationId: string; id: string; users: string[]; team: string | null}
  | {action: 'respond'; organizationId: string; id: string; response: 'accepted' | 'declined' | 'withdrawn'}
  | {action: 'recognize'; organizationId: string; id: string; user: string; recognition: Recognition};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIVITY = /^[A-Za-z0-9_:-]{1,100}$/;
const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
const clean = (v: unknown, min: number, max: number) => {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').trim();
  return [...s].length >= min && [...s].length <= max && !/[\p{Cc}\p{Cf}<>]/u.test(s.replace(/\n/g, '')) ? s : null;
};

/** Same bounded-text rule, shared with the internal missions market (no second sanitizer). */
export const cleanChallengeText = clean;

/** Decode a bounded form into one action; anything unexpected → null (400). */
export function decodeChallengeForm(f: {get(k: string): unknown; getAll(k: string): unknown[]}): ChallengeAction | null {
  const organizationId = String(f.get('organization_id') ?? ''), action = String(f.get('action') ?? '');
  if (!UUID.test(organizationId)) return null;
  const id = String(f.get('id') ?? ''), revision = Number(f.get('revision'));
  if (action === 'save') {
    const title = clean(f.get('title'), 3, 120), brief = clean(f.get('brief'), 10, 2000), requirements = clean(f.get('requirements') ?? '', 0, 2000);
    const activity = String(f.get('activity') ?? ''), max = Number(f.get('max'));
    const competencies = f.getAll('competencies').map(String);
    const dueRaw = String(f.get('due') ?? '');
    const due = dueRaw ? (/^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? dueRaw + 'T23:59:59Z' : 'x') : null;
    if (title === null || brief === null || requirements === null || !ACTIVITY.test(activity) || !Number.isInteger(max) || max < 1 || max > 200 ||
      !competencies.length || competencies.length > 10 || new Set(competencies).size !== competencies.length || !competencies.every(c => KEYS.includes(c as CompetencyKey)) ||
      due === 'x' || (id && !UUID.test(id)) || !Number.isInteger(revision) || revision < 0) return null;
    return {action, organizationId, input: {id: id || null, revision, title, brief, requirements, activity, competencies: competencies as CompetencyKey[], max,
      teamMode: f.get('team_mode') === 'on', due}};
  }
  if (!UUID.test(id)) return null;
  if (action === 'open' || action === 'close') return Number.isInteger(revision) && revision >= 1 ? {action, organizationId, id, revision} : null;
  if (action === 'invite') {
    const users = f.getAll('users').map(String), team = clean(f.get('team') ?? '', 0, 60);
    if (!users.length || users.length > 50 || !users.every(u => UUID.test(u)) || new Set(users).size !== users.length || team === null) return null;
    return {action, organizationId, id, users, team: team || null};
  }
  if (action === 'respond') {
    const response = String(f.get('response'));
    return ['accepted', 'declined', 'withdrawn'].includes(response) ? {action, organizationId, id, response: response as 'accepted' | 'declined' | 'withdrawn'} : null;
  }
  if (action === 'recognize') {
    const user = String(f.get('user') ?? ''), recognition = String(f.get('recognition'));
    return UUID.test(user) && (RECOGNITIONS as readonly string[]).includes(recognition) ? {action, organizationId, id, user, recognition: recognition as Recognition} : null;
  }
  return null;
}

/** Delivery tracking from the existing practice pipeline (rows already filtered by RLS for the viewer). */
export type DeliveryState = 'not_started' | 'submitted' | 'reviewed';
export function deliveryState(userId: string, activityKey: string, submissions: readonly {user_id: string; activity_key: string}[],
  reviewed: readonly {user_id: string; activity_key: string; review_source: string}[]): DeliveryState {
  if (reviewed.some(r => r.user_id === userId && r.activity_key === activityKey && (r.review_source === 'manager' || r.review_source === 'admin'))) return 'reviewed';
  return submissions.some(r => r.user_id === userId && r.activity_key === activityKey) ? 'submitted' : 'not_started';
}

/** RPC name + arguments; the actor always comes from the verified server session, never the form. */
export function challengeRpc(actorId: string, a: ChallengeAction): {fn: string; args: Record<string, unknown>} {
  if (!UUID.test(actorId)) throw new Error('FORBIDDEN');
  switch (a.action) {
    case 'save': return {fn: 'save_organization_challenge', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.input.id, p_expected_revision: a.input.revision,
      p_title: a.input.title, p_brief: a.input.brief, p_requirements: a.input.requirements, p_activity: a.input.activity, p_competencies: a.input.competencies,
      p_max: a.input.max, p_team_mode: a.input.teamMode, p_due: a.input.due}};
    case 'open': case 'close': return {fn: 'set_organization_challenge_status', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id, p_expected_revision: a.revision, p_status: a.action === 'open' ? 'open' : 'closed'}};
    case 'invite': return {fn: 'invite_organization_challenge', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id, p_users: a.users, p_team_label: a.team}};
    case 'respond': return {fn: 'respond_organization_challenge', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id, p_response: a.response}};
    case 'recognize': return {fn: 'recognize_organization_challenge', args: {p_actor: actorId, p_org: a.organizationId, p_id: a.id, p_user: a.user, p_recognition: a.recognition}};
  }
}

const KNOWN_ERRORS = ['FORBIDDEN', 'NOT_FOUND', 'REVISION_CONFLICT', 'CHALLENGE_FULL', 'CHALLENGE_NOT_OPEN', 'CHALLENGE_CLOSED', 'INVALID_CHALLENGE_TRANSITION',
  'INVALID_CHALLENGE_ACTIVITY', 'INVALID_CHALLENGE_COMPETENCIES', 'INVALID_CHALLENGE_DUE', 'INVALID_CHALLENGE_INVITE'] as const;
export type ChallengeError = typeof KNOWN_ERRORS[number] | 'UNAVAILABLE';
export function challengeError(message: unknown): ChallengeError {
  const m = String(message ?? '');
  return KNOWN_ERRORS.find(k => m.includes(k)) ?? 'UNAVAILABLE';
}

/** Leader summary: counts only (identities are visible solely through RLS on participant rows). */
export function challengeSummary(c: Challenge, rows: readonly Participation[]) {
  const mine = rows.filter(r => r.challenge_id === c.id);
  const count = (s: ParticipantStatus) => mine.filter(r => r.status === s).length;
  return {invited: count('invited'), accepted: count('accepted'), declined: count('declined'), withdrawn: count('withdrawn'),
    seatsLeft: Math.max(0, c.max_participants - count('invited') - count('accepted'))};
}
export function challengesEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_CHALLENGES === '1';
}
