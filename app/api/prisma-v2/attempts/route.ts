import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {prismaV2Session, prismaV2SavingEnabled} from '../../../../lib/prisma-engine-v2/server';
import {attemptFailureStatus, decodeWrite} from '../../../../lib/prisma-engine-v2/attempts';

export const dynamic = 'force-dynamic';

function fail(error: unknown) {
  const s = attemptFailureStatus(error instanceof Error ? error.message : '');
  return privateJson({error: s.error}, s.status);
}

/** Simulaciones abiertas (para continuar donde se quedó) y últimas terminadas. */
export async function GET() {
  if (!prismaV2SavingEnabled()) return privateJson({saving: false, signedIn: false, open: [], finished: []});
  try {
    const session = await prismaV2Session();
    if (!session) return privateJson({saving: true, signedIn: false, open: [], finished: []});
    if (!(await consumeRateLimit('prisma-v2-read:' + session.actorId, 60, 600)).allowed) return privateJson({error: 'RATE_LIMITED'}, 429);
    return privateJson({saving: true, signedIn: true, ...(await session.service.list(session.actorId))});
  } catch (error) { return fail(error); }
}

export async function POST(req: Request) {
  if (!prismaV2SavingEnabled()) return privateJson({error: 'NOT_FOUND'}, 404);
  if (!trustedWorkspaceMutation(req)) return privateJson({error: 'FORBIDDEN'}, 403);
  let body: unknown;
  try { body = await req.json(); } catch { return privateJson({error: 'INVALID_REQUEST'}, 400); }
  const write = decodeWrite(body);
  if (!write) return privateJson({error: 'INVALID_REQUEST'}, 400);
  try {
    const session = await prismaV2Session();
    if (!session) return privateJson({error: 'UNAUTHENTICATED'}, 401);
    if (!(await consumeRateLimit('prisma-v2-write:' + session.actorId, 120, 600)).allowed) return privateJson({error: 'RATE_LIMITED'}, 429);
    if (write.kind === 'start') return privateJson(await session.service.start(session.actorId, write), 201);
    return privateJson(await session.service.act(session.actorId, write));
  } catch (error) { return fail(error); }
}
