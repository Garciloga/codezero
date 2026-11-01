import {resolveBusinessContext} from '../../../../lib/features/business-intelligence/server/context';
import {runAction, ActionError} from '../../../../lib/features/business-intelligence/server/actions';
import {ValidationError} from '../../../../lib/features/business-intelligence/domain/validate';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';
const PAGES: Record<string, string> = {services: '/business/services/'};
export async function POST(req: Request, {params}: {params: Promise<{organizationId: string}>}) {
 const {organizationId} = await params;
 if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL)) return new Response(null, {status: 403});
 const r = await resolveBusinessContext(organizationId);
 if (!r) return new Response(null, {status: 404});
 const rate = await consumeRateLimit('business-intel:' + r.ctx.actorId, 60, 600);
 if (!rate.allowed) return new Response(null, {status: 429});
 const f = await boundedForm(req, 220_000).catch(() => null);
 if (!f) return new Response(null, {status: 400});
 const action = String(f.get('action') ?? '');
 let status = 'ok', module = action.split('.')[0];
 try { module = (await runAction(r.ctx, action, f)).module; }
 catch (e) {
  if (e instanceof ValidationError) status = 'invalid_' + e.field;
  else if (e instanceof ActionError) status = e.message.toLowerCase();
  else { console.error('business-intel action', r.ctx.correlationId, action); status = 'unavailable'; }
 }
 const base = PAGES[module] ? PAGES[module] + organizationId : '/business/intelligence/' + organizationId + (module === 'settings' ? '' : '/' + module);
 const url = new URL(base, req.url); url.searchParams.set('status', status);
 return Response.redirect(url, 303);
}
