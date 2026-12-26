import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {getServerUser} from '../../../../lib/supabase-server';
import {prismaV2TeamEnabled, setShare, shareStatus, validShareInput} from '../../../../lib/prisma-engine-v2/team-server';

export const dynamic = 'force-dynamic';

function fail(error: unknown) {
  const m = error instanceof Error ? error.message : '';
  if (m === 'UNAUTHENTICATED') return privateJson({error: m}, 401);
  if (m === 'NOT_FOUND') return privateJson({error: m}, 404);
  return privateJson({error: 'TEAM_SHARE_UNAVAILABLE'}, 500);
}

/** ¿Con qué organizaciones comparto esta simulación terminada? */
export async function GET(req: Request) {
  if (!prismaV2TeamEnabled()) return privateJson({enabled: false, organizations: []});
  const attempt = new URL(req.url).searchParams.get('attempt') ?? '';
  try {
    const {data: {user}} = await getServerUser();
    if (!user) return privateJson({enabled: true, organizations: []});
    if (!(await consumeRateLimit('prisma-v2-share-read:' + user.id, 60, 600)).allowed) return privateJson({error: 'RATE_LIMITED'}, 429);
    return privateJson({enabled: true, organizations: await shareStatus(attempt)});
  } catch (e) { return fail(e); }
}

export async function POST(req: Request) {
  if (!prismaV2TeamEnabled()) return privateJson({error: 'NOT_FOUND'}, 404);
  if (!trustedWorkspaceMutation(req)) return privateJson({error: 'FORBIDDEN'}, 403);
  let body: unknown;
  try { body = await req.json(); } catch { return privateJson({error: 'INVALID_REQUEST'}, 400); }
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object' || Object.keys(b).sort().join() !== 'attempt,enabled,organization'
    || !validShareInput(b.organization, b.attempt) || typeof b.enabled !== 'boolean') return privateJson({error: 'INVALID_REQUEST'}, 400);
  try {
    const {data: {user}} = await getServerUser();
    if (!user) return privateJson({error: 'UNAUTHENTICATED'}, 401);
    if (!(await consumeRateLimit('prisma-v2-share-write:' + user.id, 30, 600)).allowed) return privateJson({error: 'RATE_LIMITED'}, 429);
    return privateJson(await setShare(b.organization as string, b.attempt as string, b.enabled));
  } catch (e) { return fail(e); }
}
