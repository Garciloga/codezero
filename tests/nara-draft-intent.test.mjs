import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NARA_TICKET_DRAFT_FRAGMENT,isNaraDraftHandoff} from '../lib/nara-draft-intent.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const assistant=read('app/components/nara-assistant.tsx');
const fields=read('app/components/nara-ticket-fields.tsx');

test('The customer must intentionally navigate from Nara to load a staged ticket draft',()=>{
  assert.equal(NARA_TICKET_DRAFT_FRAGMENT,'#nara-draft');
  assert.equal(isNaraDraftHandoff('#nara-draft'),true);
  for(const wrong of ['',null,undefined,'#nara-drafts','#nara-draft-old','#NARA-DRAFT','nara-draft',
    '#nara-draft?from=other','#nara-draft%00',{},0])
    assert.equal(isNaraDraftHandoff(wrong),false,String(wrong));
});
test('Nara prepares a draft only with the intentional fragment; generic navigation stays generic',()=>{
  assert.match(assistant,/router\.push\('\/help\/tickets'\+NARA_TICKET_DRAFT_FRAGMENT\)/);
  assert.match(fields,/if\(!isNaraDraftHandoff\(window\.location\.hash\)\)/);
  assert.match(fields,/sessionStorage\.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
  assert.match(fields,/parseNaraTicketDraft\(raw, userId\)/);
});
test('The fragment conveys no secrets, no identity, and grants no support permissions',()=>{
  assert.doesNotMatch(NARA_TICKET_DRAFT_FRAGMENT,/user|token|key=|secret|ticketId|question|description/);
  assert.match(fields,/parseNaraTicketDraft\(raw, userId\)/);
  assert.doesNotMatch(fields,/createAdminSupabase|service_role|mutate_support_ticket/);
});
