import 'server-only';
import {workspaceUser} from '../workspace-server';
import {consumeRateLimit} from '../rate-limit';
import {createAdminSupabase} from '../admin';
import {personalDetroidSession} from '../detroid/server';
import {prismaSeasonsEnabled} from './narrative/server';
import {prismaAnalyticsEnabled} from '../detroid/prisma-analytics-server';
import {supabaseSeasonRepository} from './narrative/supabase-season-repository';
import {PLAYABLE,REPLAYABLE} from './narrative/season-runtime';
import type {CareerPositionKey} from '../career-guidance';
import {positionArc} from './position-trees';
import {createPositionService,replayPosition} from './position-history';
import {positionTreeView} from './position-view';
import {organizationPositionAnalytics,teamPositionView,type Grouping,type ScopedRow} from './position-team';

/** OFF by default; requires the season store and Detroid to be enabled too. */
export function positionTreesEnabled(env: Record<string,string|undefined> = process.env) {
  return env.CODEZERO_PRISMA_POSITION_TREES === '1' && prismaSeasonsEnabled(env);
}
/**
 * Release gate: only chapters with an approved/published status are playable.
 * Every authored chapter is still 'draft', so this returns [] and the API 404s.
 */
export function releasedPositionArc(position: CareerPositionKey) {
  const arc = positionArc(position), released = [] as typeof arc[number][];
  for (const ch of arc) { if (!PLAYABLE.includes(ch.status)) break; released.push(ch); }
  return released;
}
function replayableArc(position: CareerPositionKey) {
  const arc = positionArc(position), out = [] as typeof arc[number][];
  for (const ch of arc) { if (!REPLAYABLE.includes(ch.status)) break; out.push(ch); }
  return out;
}

export async function positionSession(position: CareerPositionKey) {
  if (!positionTreesEnabled() || !releasedPositionArc(position).length) return null;
  const session = await personalDetroidSession(); if (!session) return null;
  const actorId = session.actor.id, repo = supabaseSeasonRepository(createAdminSupabase(), actorId);
  const service = createPositionService(position, repo, releasedPositionArc(position));
  return {actorId, service, async tree(attemptId: string, month: number) {
    const attempt = await repo.load(attemptId);
    if (!attempt || attempt.ownerId !== actorId) throw Error('ATTEMPT_NOT_FOUND');
    return positionTreeView(position, replayPosition(position, attempt, releasedPositionArc(position)), month);
  }};
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type ScopeResult = {level: string; teams: {id: string; name: string}[]; rows: Omit<ScopedRow,'organizationId'>[]};

async function readScope(org: string, level: 'team'|'organization') {
  if (!positionTreesEnabled() || !prismaAnalyticsEnabled() || !UUID.test(org)) throw Error('NOT_FOUND');
  const s = await workspaceUser(); if (!s) throw Error('UNAUTHENTICATED');
  // Per authenticated viewer, so one user cannot exhaust another viewer's budget for the same organization.
  if (!(await consumeRateLimit('prisma-position-analytics:' + s.user.id, 30, 600)).allowed) throw Error('RATE_LIMITED');
  const {data, error} = await createAdminSupabase().rpc('prisma_position_progress_scope', {p_actor: s.user.id, p_org: org, p_level: level});
  if (error) throw Error(error.code === '42501' ? 'FORBIDDEN' : 'ANALYTICS_UNAVAILABLE');
  const r = data as ScopeResult;
  if (!r || r.level !== level || !Array.isArray(r.rows) || !Array.isArray(r.teams)) throw Error('ANALYTICS_UNAVAILABLE');
  const rows: ScopedRow[] = r.rows.map(x => ({...x, organizationId: org}));
  if (rows.some(x => x.userId === s.user.id && level === 'team')) throw Error('ANALYTICS_UNAVAILABLE');
  return {rows, teams: r.teams};
}
export async function readTeamPositionProgress(org: string) {
  const {rows} = await readScope(org, 'team');
  return teamPositionView(org, rows, replayableArc);
}
export async function readOrganizationPositionAnalytics(org: string, groupBy: Grouping) {
  const {rows, teams} = await readScope(org, 'organization');
  return organizationPositionAnalytics(org, rows, groupBy, teams, replayableArc);
}
