import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CampaignRun, CampaignRunRepository, ProgressRow} from './campaign-run-service.ts';

/** Durable adapter over `prisma_campaign_run_store` (service_role only).
 * actorId must come from a verified session; the RPC re-checks live membership. */
export function supabaseCampaignRunRepository(client: Pick<SupabaseClient, 'rpc'>, actorId: string): CampaignRunRepository {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID.test(actorId)) throw Error('INVALID_ACTOR');
  async function run(action: string, org: string, id: string, expected: number | null = null, value: CampaignRun | null = null) {
    if (!UUID.test(org)) throw Error('NOT_FOUND');
    if (value && (value.ownerId !== actorId || value.organizationId !== org)) throw Error('FORBIDDEN');
    const {data, error} = await client.rpc('prisma_campaign_run_store', {p_actor: actorId, p_org: org, p_action: action, p_id: id, p_expected: expected, p_run: value});
    if (error) throw Error(error.code === '42501' ? 'FORBIDDEN' : 'CAMPAIGN_STORE_UNAVAILABLE');
    if (!data || typeof data.applied !== 'boolean' || !Object.hasOwn(data, 'run')) throw Error('INVALID_STORE_RESPONSE');
    return {applied: data.applied as boolean, row: data.run ? fromRow(data.run) : null};
  }
  function fromRow(r: Record<string, unknown>, oversight = false): CampaignRun {
    const out: CampaignRun = {id: r.id as string, organizationId: r.organization_id as string, ownerId: r.owner_id as string,
      campaignId: r.campaign_id as string, campaignVersion: r.campaign_version as number, revision: Number(r.revision),
      commands: r.commands as CampaignRun['commands'], stateDigest: r.state_digest as string, progress: r.progress as CampaignRun['progress']};
    if (!oversight && out.ownerId !== actorId || !Array.isArray(out.commands) || !Number.isSafeInteger(out.revision)) throw Error('INVALID_STORE_RESPONSE');
    return out;
  }
  return {
    async read(org, id) { return (await run('read', org, id)).row; },
    async insert(value) { return (await run('insert', value.organizationId, value.id, null, value)).applied; },
    async compareAndSwap(org, id, expected, next) { return (await run('compare_and_swap', org, id, expected, next)).applied; },
    async listProgress(org) {
      if (!UUID.test(org)) throw Error('NOT_FOUND');
      const {data, error} = await client.rpc('prisma_campaign_oversight', {p_actor: actorId, p_org: org, p_action: 'progress', p_owner: null, p_id: null});
      if (error) throw Error(error.code === '42501' ? 'FORBIDDEN' : 'CAMPAIGN_STORE_UNAVAILABLE');
      if (!Array.isArray(data)) throw Error('INVALID_STORE_RESPONSE');
      return data as ProgressRow[];
    },
    async readForOversight(org, owner, id) {
      if (!UUID.test(org) || !UUID.test(owner)) throw Error('NOT_FOUND');
      const {data, error} = await client.rpc('prisma_campaign_oversight', {p_actor: actorId, p_org: org, p_action: 'read', p_owner: owner, p_id: id});
      if (error) throw Error(error.code === '42501' ? 'FORBIDDEN' : 'CAMPAIGN_STORE_UNAVAILABLE');
      if (data === null) return null;
      const r = fromRow(data as Record<string, unknown>, true);
      if (r.ownerId !== owner || r.organizationId !== org) throw Error('INVALID_STORE_RESPONSE');
      return r;
    },
  };
}
