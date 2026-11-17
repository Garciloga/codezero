import 'server-only';
import {createAdminSupabase} from '../admin';
import {getServerUser} from '../supabase-server';
import {prismaV2SavingEnabled} from './server';
import {summarizeTeam, type SharedRow} from './team.ts';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ATTEMPT = /^[a-zA-Z0-9_-]{8,100}$/;

/** Apagado hasta aplicar 20261117120000_prisma_v2_team_shares.sql y revisarlo en QA. */
export function prismaV2TeamEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_PRISMA_V2_TEAM === '1' && prismaV2SavingEnabled(env);
}
export const validShareInput = (org: unknown, attempt: unknown) =>
  typeof org === 'string' && UUID.test(org) && typeof attempt === 'string' && ATTEMPT.test(attempt);

function secure(error: {code?: string} | null) {
  if (error?.code === '42501') throw new Error('NOT_FOUND');
  if (error) throw new Error('TEAM_SHARE_UNAVAILABLE');
}
async function actor() {
  if (!prismaV2TeamEnabled()) throw new Error('NOT_FOUND');
  const {data: {user}} = await getServerUser();
  if (!user) throw new Error('UNAUTHENTICATED');
  return user.id;
}

/** Organizaciones de la persona y si cada una ve esta simulación terminada. */
export async function shareStatus(attempt: string) {
  if (!ATTEMPT.test(attempt)) throw new Error('NOT_FOUND');
  const me = await actor();
  const {data, error} = await createAdminSupabase().rpc('prisma_v2_team_share_status', {p_actor: me, p_attempt: attempt});
  secure(error);
  if (!Array.isArray(data)) throw new Error('TEAM_SHARE_UNAVAILABLE');
  return data.filter((o): o is {id: string; name: string; enabled: boolean} =>
    !!o && typeof o.id === 'string' && UUID.test(o.id) && typeof o.name === 'string' && typeof o.enabled === 'boolean');
}

export async function setShare(org: string, attempt: string, enabled: boolean) {
  if (!validShareInput(org, attempt) || typeof enabled !== 'boolean') throw new Error('NOT_FOUND');
  const me = await actor();
  const {data, error} = await createAdminSupabase().rpc('prisma_v2_team_share_manage', {p_actor: me, p_org: org, p_attempt: attempt, p_enable: enabled});
  secure(error);
  return {enabled: data === true};
}

/** Vista del líder. La base de datos decide quién puede ver qué; aquí solo se resume. */
export async function teamResults(org: string, locale: 'es' | 'en' = 'es') {
  if (!UUID.test(org)) throw new Error('NOT_FOUND');
  const me = await actor();
  const {data, error} = await createAdminSupabase().rpc('prisma_v2_team_results', {p_actor: me, p_org: org});
  secure(error);
  const rows = (data?.rows ?? []) as SharedRow[], chain = (data?.chain ?? []) as SharedRow[];
  if (!Array.isArray(rows) || !Array.isArray(chain)) throw new Error('TEAM_SHARE_UNAVAILABLE');
  return summarizeTeam(rows, chain, locale);
}
