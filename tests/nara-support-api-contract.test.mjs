import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const nara=src('app/components/nara-assistant.tsx');
const detail=src('app/help/tickets/[id]/page.tsx');
const create=src('app/api/support/tickets/route.ts');
const reply=src('app/api/support/tickets/[id]/reply/route.ts');
const state=src('app/api/support/tickets/[id]/state/route.ts');

test('Cases waiting for customers link directly to the authenticated reply input',()=>{
  assert.ok(nara.includes('#reply-body'));
  assert.ok(nara.includes('ticket.needsReply&&<Link'));
  assert.ok(detail.includes('<textarea id="reply-body" name="body"'));
  assert.ok(detail.includes('ticket.status === "waiting_user"'));
  assert.ok(detail.includes('Este caso espera tu respuesta'));
});
test('Ticket creation checks origin, session, size, rate limit and module',()=>{
  for(const value of [
    'isTrustedBrowserRequest(req)','supabase.auth.getUser()',
    'consumeRateLimit(','boundedForm(req,','isSupportModule(affectedModule)',
    'admin.rpc("mutate_support_ticket"','p_actor: user.id','p_action: "create"'
  ])assert.ok(create.includes(value),value);
  assert.ok(!nara.includes('createAdminSupabase'));
});
test('Replies use the current session, never a client-supplied actor',()=>{
  for(const value of [
    'isTrustedBrowserRequest(req)','supabase.auth.getUser()',
    'consumeRateLimit(','boundedForm(req, FORM_LIMIT_BYTES)',
    'Number.isSafeInteger(ticketId)','body.length > 8000',
    'p_actor: user.id','p_action: "reply"','p_ticket: ticketId','TICKET_NOT_FOUND'
  ])assert.ok(reply.includes(value),value);
  assert.ok(!reply.includes('form.get("user_id")'));
  assert.ok(!reply.includes('form.get("p_actor")'));
});
test('Ticket detail is strictly owner-scoped',()=>{
  for(const value of ['if (!user) redirect("/login")','.eq("id",ticketId)',
    '.eq("user_id",user.id)','if (!ticket) notFound()',
    '.from("support_ticket_messages")','.eq("ticket_id",ticketId)'])
    assert.ok(detail.includes(value),value);
});
test('Customer state changes remain opt-in and session-authorized',()=>{
  for(const value of [
    'process.env.CODEZERO_ENVIRONMENT !== "sandbox"',
    'process.env.GARCILOGA_SUPPORT_CUSTOMER_STATE !== "1"',
    'isTrustedBrowserRequest(req)','p_actor: user.id, p_ticket: ticketId, p_action: action',
    'action !== "close" && action !== "reopen"'
  ])assert.ok(state.includes(value),value);
});
