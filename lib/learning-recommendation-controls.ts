import type {RecommendationControl} from './learning-recommendations.ts';
import {RECOMMENDER_VERSION} from './learning-recommendations.ts';

/** C1 · Durable dismiss/snooze controls. Uses the signed-in RLS client only; identity
 * is auth.uid() inside the database. Off by default: the SQL is a local DRAFT until
 * F2 installs it, and the UI keeps its per-device fallback while this is disabled. */
export const recommendationControlsEnabled = (env: Record<string, string|undefined> = process.env) => env.GARCILOGA_RECOMMENDATION_CONTROLS === '1';
type Rpc = {rpc(name: string, args: Record<string, unknown>): PromiseLike<{data: unknown; error: {code?: string}|null}>};
type Select = {from(table: string): {select(columns: string): {eq(k: string, v: unknown): unknown; is(k: string, v: null): unknown}}};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIVITY = /^[a-zA-Z0-9_:-]{1,120}$/;
const DAY = 86400000;

export type ControlInput = {organizationId: string|null; activityKey: string; state: 'dismissed'|'snoozed'|'cleared'; until: string|null; requestId: string};
export function decodeControl(value: unknown, now = Date.now()): ControlInput|null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const keys = ['organizationId', 'activityKey', 'state', 'until', 'requestId'];
  if (Object.keys(v).length !== keys.length || keys.some(k => !Object.hasOwn(v, k))) return null;
  if (!(v.organizationId === null || (typeof v.organizationId === 'string' && UUID.test(v.organizationId)))) return null;
  if (typeof v.activityKey !== 'string' || !ACTIVITY.test(v.activityKey) || typeof v.requestId !== 'string' || !UUID.test(v.requestId)) return null;
  if (v.state === 'snoozed') {
    if (typeof v.until !== 'string' || !Number.isFinite(Date.parse(v.until))) return null;
    const until = Date.parse(v.until);
    if (until <= now || until > now + 90 * DAY) return null;
  } else if (!(v.state === 'dismissed' || v.state === 'cleared') || v.until !== null) return null;
  return v as ControlInput;
}

export async function writeControl(client: Rpc, input: ControlInput) {
  const {data, error} = input.state === 'cleared'
    ? await client.rpc('clear_recommendation_control', {p_org: input.organizationId, p_activity: input.activityKey})
    : await client.rpc('set_recommendation_control', {p_org: input.organizationId, p_activity: input.activityKey, p_version: RECOMMENDER_VERSION,
        p_state: input.state, p_until: input.until, p_request: input.requestId});
  if (error) throw Error(error.code === '42501' ? 'FORBIDDEN' : /REQUEST_CONFLICT/.test(JSON.stringify(error)) ? 'REQUEST_CONFLICT' : 'CONTROLS_UNAVAILABLE');
  return data as {applied: boolean};
}

/** Own controls for one context; RLS hides rows of other people or lost contexts. */
export async function readControls(client: Select, organizationId: string|null): Promise<RecommendationControl[]> {
  const q = client.from('learning_recommendation_controls').select('activity_key,state,until');
  const r = await (organizationId === null ? q.is('organization_id', null) : q.eq('organization_id', organizationId)) as {data: {activity_key: string; state: 'dismissed'|'snoozed'; until: string|null}[]|null; error: unknown};
  if (r.error) throw Error('CONTROLS_UNAVAILABLE');
  return (r.data ?? []).map(row => ({activityKey: row.activity_key, state: row.state, until: row.until}));
}
