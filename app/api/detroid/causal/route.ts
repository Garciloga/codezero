import {causalCampaignSession, prismaCausalEnabled} from '../../../../lib/detroid/causal-campaign-server';
import {privateJson, failure, attemptId} from '../../../../lib/detroid/http';
import {boundedJson} from '../../../../lib/bounded-json';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CAUSAL_CONFLICTS = ['CHOICE_UNAVAILABLE', 'RUN_CONFLICT'];

async function session(org: string | null) {
  if (!org || !UUID.test(org)) return {error: privateJson({error: 'INVALID_REQUEST'}, 400)};
  const s = await causalCampaignSession(org);
  if (!s) return {error: privateJson({error: 'UNAUTHENTICATED'}, 401)};
  if (!s.actor) return {error: privateJson({error: 'NOT_FOUND'}, 404)};
  return {s};
}
const fail = (e: unknown) => e instanceof Error && CAUSAL_CONFLICTS.includes(e.message) ? privateJson({error: e.message}, 409)
  : e instanceof Error && e.message === 'CAMPAIGN_UNAVAILABLE' ? privateJson({error: 'NOT_FOUND'}, 404) : failure(e);

export async function GET(req: Request) {
  if (!prismaCausalEnabled()) return privateJson({error: 'NOT_FOUND'}, 404);
  const p = new URL(req.url).searchParams, id = p.get('id'), view = p.get('view') ?? 'state', owner = p.get('owner');
  const allowed = view === 'board' ? ['org', 'view'] : view === 'inspect' ? ['org', 'view', 'owner', 'id'] : ['org', 'id', 'view'];
  if (!['state', 'history', 'board', 'inspect'].includes(view) || [...p.keys()].some(k => !allowed.includes(k) || p.getAll(k).length > 1)
    || (view !== 'board' && !attemptId(id)) || (view === 'inspect' && !(owner && UUID.test(owner)))) return privateJson({error: 'INVALID_REQUEST'}, 400);
  try {
    const r = await session(p.get('org')); if (r.error) return r.error;
    const {actor, service, leader} = r.s!;
    if (view === 'board') return privateJson(await service!.progressBoard(actor!, {leader}));
    if (view === 'inspect') return privateJson(await service!.inspect(actor!, owner!, id!));
    return privateJson(view === 'history' ? await service!.history(actor!, id!) : await service!.view(actor!, id!));
  } catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  if (!prismaCausalEnabled()) return privateJson({error: 'NOT_FOUND'}, 404);
  if (!trustedWorkspaceMutation(req)) return privateJson({error: 'FORBIDDEN'}, 403);
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return privateJson({error: 'INVALID_CONTENT_TYPE'}, 415);
  try {
    const r = await session(new URL(req.url).searchParams.get('org')); if (r.error) return r.error;
    const {actor, service} = r.s!;
    const rate = await consumeRateLimit('prisma-causal:' + actor!.id, 60, 600); if (!rate.allowed) return privateJson({error: 'RATE_LIMITED'}, 429);
    let body: Record<string, unknown>;
    try { body = await boundedJson(req, 16000) as Record<string, unknown>; } catch { return privateJson({error: 'INVALID_BODY'}, 400); }
    if (!body || typeof body !== 'object' || !attemptId(body.id)) return privateJson({error: 'INVALID_REQUEST'}, 400);
    if (body.action === 'start') {
      if (typeof body.campaignId !== 'string' || !Number.isSafeInteger(body.campaignVersion)) return privateJson({error: 'INVALID_REQUEST'}, 400);
      return privateJson(await service!.start(actor!, {id: body.id, campaignId: body.campaignId, campaignVersion: body.campaignVersion as number}), 201);
    }
    if (body.action === 'decide') return privateJson(await service!.decide(actor!, body.id, body.command));
    if (body.action === 'recover') return privateJson(await service!.recover(actor!, body.id));
    return privateJson({error: 'INVALID_REQUEST'}, 400);
  } catch (e) { return fail(e); }
}
