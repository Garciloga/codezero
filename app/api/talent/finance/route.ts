import { readFinance, command, bindCustomer, issueInvoice, invoiceAction, fiscal } from '../../../../lib/talent/finance/server';
import { checkout, changeSubscription } from '../../../../lib/talent/finance/subscriptions';
import {confirmHire} from '../../../../lib/talent/integration/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
function failure(error: unknown) {
  const code = error instanceof Error && /^[A-Z][A-Z0-9_]{2,80}$/.test(error.message) ? error.message : 'INVALID_FINANCE_REQUEST';
  const status = /FORBIDDEN|DISABLED/.test(code) ? 403 : /UNAVAILABLE|FAILED/.test(code) ? 503 : /CONFLICT|IMMUTABLE/.test(code) ? 409 : 400;
  return Response.json({ error: code }, { status, headers: { 'Cache-Control': 'no-store' } });
}
export async function GET(req: Request) {
  try { return Response.json(await readFinance(new URL(req.url).searchParams.get('organization') ?? ''), { headers: { 'Cache-Control': 'no-store' } }); } catch (e) { return failure(e); }
}
export async function POST(req: Request) {
  // Cookie-authenticated mutations accept only the same application origin.
  if (![new URL(req.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(req.headers.get('origin')??'')) return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  if (!req.headers.get('content-type')?.includes('application/json')) return new Response('JSON required', { status: 415 });
  const raw = await req.text(); if (raw.length > 100000) return new Response('Too large', { status: 413 });
  try {
    const body = JSON.parse(raw); const org = body.organization;
    let result: unknown;
    if (body.operation === 'hire') result=await confirmHire(org,body.command);
    else if (body.operation === 'command') result = await command(org, body.command);
    else if (body.operation === 'customer') result = await bindCustomer(org, body.clientId, body.customerId);
    else if (body.operation === 'invoice') result = await issueInvoice(org, body.projectId, body.milestone);
    else if (body.operation === 'invoice_action' && ['finalize', 'void'].includes(body.action)) result = await invoiceAction(org, body.invoiceId, body.action);
    else if (body.operation === 'fiscal') result = await fiscal(org, body.clientId, body.data, body.projectId);
    else if (body.operation === 'checkout') result = await checkout(org, body.clientId, body.plan, body.channel, body.interval);
    else if (body.operation === 'subscription' && ['cancel', 'resume', 'preview', 'change'].includes(body.action)) result = await changeSubscription(org, body.action, body.plan, body.interval, body.prorationDate);
    else throw Error('INVALID_OPERATION');
    return Response.json({ result: result ?? null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) { return failure(e); }
}
