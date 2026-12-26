import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {prismaPositionQaSession} from '../../../../lib/prisma-evolution/position-content/qa-server';
import {prismaPositionQaEnabled} from '../../../../lib/prisma-evolution/position-content/position-qa-flag';
import {decodePositionWrite} from '../../../../lib/prisma-evolution/position-content/position-http';
import {seasonId,seasonFailureStatus} from '../../../../lib/prisma-evolution/narrative/http';

export const dynamic = 'force-dynamic';

function fail(error:unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message === 'INVALID_REQUEST') return privateJson({error:message},400);
  const status = seasonFailureStatus(message);
  return privateJson({error:status.error},status.status);
}

export async function GET(req:Request) {
  if (!prismaPositionQaEnabled()) return privateJson({error:'NOT_FOUND'},404);
  const params = new URL(req.url).searchParams, id = params.get('id'), view = params.get('view');
  if (!seasonId(id) || [...params.keys()].some(k=>k!=='id'&&k!=='view') ||
    (view !== null && view !== 'chronology' && view !== 'graph' && view !== 'complementary')) return privateJson({error:'INVALID_REQUEST'},400);
  try {
    const session = await prismaPositionQaSession();
    if (!session) return privateJson({error:'NOT_FOUND'},404);
    if (!(await consumeRateLimit('prisma-position-qa-read:'+session.actorId,40,600)).allowed)
      return privateJson({error:'RATE_LIMITED'},429);
    return privateJson(view === 'chronology' ? await session.chronology(id) :
      view === 'graph' ? await session.graph(id) :
      view === 'complementary' ? await session.complementary(id) : await session.view(id));
  } catch(error) {return fail(error);}
}

export async function POST(req:Request) {
  if (!prismaPositionQaEnabled()) return privateJson({error:'NOT_FOUND'},404);
  if (!trustedWorkspaceMutation(req)) return privateJson({error:'FORBIDDEN'},403);
  let body:unknown;
  try {body = await req.json();} catch {return privateJson({error:'INVALID_REQUEST'},400);}
  const write = decodePositionWrite(body);
  if (!write) return privateJson({error:'INVALID_REQUEST'},400);
  try {
    const session = await prismaPositionQaSession();
    if (!session) return privateJson({error:'NOT_FOUND'},404);
    if (!(await consumeRateLimit('prisma-position-qa-write:'+session.actorId,30,600)).allowed)
      return privateJson({error:'RATE_LIMITED'},429);
    if (write.action === 'start') return privateJson(await session.start(write),201);
    return privateJson(await session.decide(write.id,write.revision,write.command));
  } catch(error) {return fail(error);}
}
