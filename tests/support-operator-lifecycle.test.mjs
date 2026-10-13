import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('operator API fails closed outside isolated sandbox and authenticates every action',()=>{
  const route=read('app/api/admin/support/tickets/action/route.ts');
  for(const rule of [
    /CODEZERO_ENVIRONMENT!=='sandbox'/,
    /GARCILOGA_SUPPORT_OPERATOR_DESK!=='1'/,
    /isTrustedBrowserRequest\(req\)/,
    /auth\.getUser\(\)/,
    /requireAdmin\(user\.id\)/,
    /consumeRateLimit/,
    /boundedForm/,
    /Number\.isSafeInteger\(id\)/,
    /p_actor:user\.id/,
    /support_operator_action/
  ]) assert.match(route,rule);
  assert.doesNotMatch(route,/form\.get\(['"](?:actor|user_id|tenant_id|organization_id)['"]\)/);
  assert.match(route,/status:403/);
  assert.match(route,/status:429/);
});

test('ticketing database draft offers separate public history and private notes',()=>{
  const sql=read('docs/operations/drafts/garciloga-support-operator-lifecycle.DRAFT.sql');
  for(const rule of [
    /DRAFT ONLY/,
    /support_ticket_events/,
    /support_ticket_internal_notes/,
    /enable row level security/,
    /is_public and exists/,
    /t\.user_id=\(select auth\.uid\(\)\)/,
    /revoke all on public\.support_ticket_events, public\.support_ticket_internal_notes/,
    /revoke all on function public\.support_operator_action/,
    /grant execute on function public\.support_operator_action[\s\S]*to service_role/,
    /for update/,
    /support_ticket_lifecycle_before/,
    /support_ticket_message_after/,
    /first_response_due_at/,
    /resolution_due_at/,
    /reopened_count/,
    /support_operator_/,
    /TICKET_INVALID_TRANSITION/,
    /RESOLUTION_REQUIRED/,
    /INVALID_ASSIGNEE/
  ]) assert.match(sql,rule);
});

test('operator screen keeps private notes away from client and allows all cycle actions',()=>{
  const queue=read('app/admin/support/page.tsx');
  const detail=read('app/admin/support/[id]/page.tsx');
  for(const content of [queue,detail]){
    assert.match(content,/requireAdmin\(user\.id\)/);
    assert.match(content,/CODEZERO_ENVIRONMENT==='sandbox'/);
    assert.match(content,/GARCILOGA_SUPPORT_OPERATOR_DESK==='1'/);
  }
  for(const action of ['assign','priority','transition','reply','note','resolve','close','reopen']){
    assert.match(detail,new RegExp('value="'+action+'"'));
  }
  assert.match(detail,/support_ticket_internal_notes/);
  assert.match(detail,/support_ticket_events/);
  assert.match(queue,/first_response_due_at/);
  assert.match(queue,/resolution_due_at/);
});

test('four language operator dictionary covers same keys',()=>{
  const content=read('lib/localization/support-ops-copy.ts');
  assert.match(content,/const es =/);
  for(const language of ['en','pt','fr'])assert.match(content,new RegExp('const '+language+':OpsCopy'));
  assert.match(content,/ticketPriorities/);
  assert.match(content,/ticketStatuses/);
});

test('draft does not enable itself in production or call external paid services',()=>{
  const files=['app/api/admin/support/tickets/action/route.ts','app/admin/support/page.tsx',
  'app/admin/support/[id]/page.tsx','docs/operations/drafts/garciloga-support-operator-lifecycle.DRAFT.sql'];
  for(const file of files){
    const data=read(file);
    assert.doesNotMatch(data,/STRIPE_SECRET_KEY|stripe\.checkout|openai\.com\/v1|resend\.emails\.send/);
  }
});
