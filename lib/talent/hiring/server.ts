import 'server-only';
import { getServerUser } from '../../supabase-server';
import { createAdminSupabase } from '../../admin';
import { talentGloballyEnabled, globallyDisabled } from '../core/flags';
import { uuid } from './input';

export function hiringEnabled() {
  return (
    talentGloballyEnabled(process.env) &&
    process.env.TALENT_HIRING_ROOM_ENABLED === '1' &&
    !globallyDisabled(process.env).has('talent.hiring_room')
  );
}
export async function hiringCall(
  org: string,
  client: string,
  vacancy: string,
  action = 'read',
  input: Record<string, unknown> = {},
) {
  if (!hiringEnabled()) throw Error('TALENT_DISABLED');
  if (![org, client, vacancy].every(uuid)) throw Error('TALENT_INVALID_INPUT');
  const {
    data: { user },
    error,
  } = await getServerUser();
  if (error || !user) throw Error('TALENT_FORBIDDEN');
  // Contract extension: clients never receive a staff role or access to base tables.
  // A service-only INVOKER gateway rechecks active profile, client membership and scope
  // inside the same transaction. The actor is ALWAYS the verified session user.
  const { data, error: dbError } = await createAdminSupabase().rpc(
    'talent_hiring_v1',
    {
      p_org: org,
      p_client: client,
      p_vacancy: vacancy,
      p_actor: user.id,
      p_action: action,
      p_input: input,
    },
  );
  if (dbError) {
    const code =
      /TALENT_(FORBIDDEN|DISABLED|NOT_FOUND|VERSION_CONFLICT|IDEMPOTENCY_CONFLICT|INVALID_TRANSITION|INVALID_INPUT)/.exec(
        dbError.message,
      )?.[0];
    throw Error(code ?? 'TALENT_INVALID_INPUT');
  }
  return data;
}
