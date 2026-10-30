import type {SupabaseClient} from '@supabase/supabase-js';
import type {SeasonRepository,StoredAttempt} from './season-service.ts';

/** Adapter for supabase/migrations/20261031080000_prisma_season_attempts.sql. Actor id must come from the session. */
export function supabaseSeasonRepository(client: Pick<SupabaseClient,'rpc'>, actorId: string): SeasonRepository {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actorId)) throw new Error('INVALID_ACTOR');
  async function rpc(action: 'read'|'save', id: string, expected: number|null, attempt: StoredAttempt|null) {
    const {data, error} = await client.rpc('prisma_season_attempt_store', {p_actor: actorId, p_action: action, p_id: id, p_expected: expected, p_attempt: attempt});
    if (error) throw new Error(error.code === '42501' ? 'FORBIDDEN' : 'SEASON_STORE_UNAVAILABLE');
    if (!data || typeof data !== 'object') throw new Error('INVALID_STORE_RESPONSE');
    return data as {applied?: boolean; attempt?: StoredAttempt|null};
  }
  return {
    async load(id) {
      const row = (await rpc('read', id, null, null)).attempt ?? null;
      if (row && (row.attemptId !== id || row.ownerId !== actorId || !Array.isArray(row.runs))) throw new Error('INVALID_STORE_RESPONSE');
      return row;
    },
    async save(attempt, expected) {
      if (attempt.ownerId !== actorId) throw new Error('FORBIDDEN');
      if (!(await rpc('save', attempt.attemptId, expected, attempt)).applied) throw new Error('REVISION_CONFLICT');
    },
    async listOwned(limit) {
      const {data, error} = await client.rpc('prisma_season_attempts_for_owner', {p_actor: actorId, p_limit: limit});
      if (error) throw new Error(error.code === '42501' ? 'FORBIDDEN' : 'SEASON_STORE_UNAVAILABLE');
      if (!Array.isArray(data)) throw new Error('INVALID_STORE_RESPONSE');
      const rows = data as StoredAttempt[];
      if (rows.some(r => !r || r.ownerId !== actorId || !Array.isArray(r.runs))) throw new Error('INVALID_STORE_RESPONSE');
      return rows;
    },
  };
}
