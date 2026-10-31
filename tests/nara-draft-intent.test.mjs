import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NARA_TICKET_DRAFT_FRAGMENT,isNaraDraftHandoff} from '../lib/nara-draft-intent.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const assistant=read('app/components/nara-assistant.tsx');
const fields=read('app/components/nara-ticket-fields.tsx');
const consumer=read('lib/nara-draft-consumer.mjs');

test('The customer must intentionally navigate from Nara to load a staged ticket draft',()=>{
  assert.equal(NARA_TICKET_DRAFT_FRAGMENT,'#nara-draft');
  assert.equal(isNaraDraftHandoff('#nara-draft'),true);
  for(const wrong of ['',null,undefined,'#nara-drafts','#nara-draft-old','#NARA-DRAFT','nara-draft',
    '#nara-draft?from=other','#nara-draft%00',{},0])
    assert.equal(isNaraDraftHandoff(wrong),false,String(wrong));
});
test('Nara prepares a draft only with the intentional fragment; generic navigation stays generic',()=>{
  assert.match(assistant,/router\.push\('\/help\/tickets'\+NARA_TICKET_DRAFT_FRAGMENT\)/);
  assert.match(fields,/takeNaraTicketDraft\(sessionStorage,window\.location\.hash,userId\)/);
  assert.match(consumer,/if\(isNaraDraftHandoff\(hash\)\)raw=storage\.getItem\(NARA_TICKET_DRAFT_KEY\)/);
  assert.match(consumer,/storage\.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
  assert.match(consumer,/parseNaraTicketDraft\(raw,userId,now\)/);
});
test('The fragment conveys no secrets, no identity, and grants no support permissions',()=>{
  assert.doesNotMatch(NARA_TICKET_DRAFT_FRAGMENT,/user|token|key=|secret|ticketId|question|description/);
  assert.match(consumer,/parseNaraTicketDraft\(raw,userId,now\)/);
  assert.doesNotMatch(fields,/createAdminSupabase|service_role|mutate_support_ticket/);
});

test('The ticket form consumes one-time Nara handoff once across StrictMode effect replays',()=>{
  assert.match(fields,/import \{useEffect,useRef,useState\} from 'react'/);
  assert.match(fields,/const handoffAttempted=useRef\(false\)/);
  assert.match(fields,/if\(handoffAttempted\.current\)return;\s*handoffAttempted\.current=true;/);
  const guard=fields.indexOf('if(handoffAttempted.current)return;');
  const consumption=fields.indexOf('takeNaraTicketDraft(sessionStorage,window.location.hash,userId)');
  assert.ok(guard>=0 && consumption>guard);
  assert.match(read('app/help/tickets/page.tsx'),/<NaraTicketFields key=\{user\.id\} userId=\{user\.id\}/);
});
