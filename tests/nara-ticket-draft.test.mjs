import test from 'node:test';
import assert from 'node:assert/strict';
import {createNaraTicketDraft,parseNaraTicketDraft,NARA_TICKET_DRAFT_TTL_MS} from '../lib/nara-ticket-draft.mjs';

const alice='00000000-0000-4000-8000-000000000001';
const bob='00000000-0000-4000-8000-000000000002';
const now=1793343600000;

test('Nara creates a reviewable, bounded ticket draft for the same account',()=>{
  const saved=createNaraTicketDraft(alice, '  No puedo  iniciar sesión.  ',now);
  const result=parseNaraTicketDraft(saved,alice,now+1000);
  assert.equal(result.subject,'Consulta: No puedo iniciar sesión.');
  assert.match(result.description,/No puedo iniciar sesión/);
  assert.equal(Object.isFrozen(result),true);
});
test('Another user in the same browser cannot consume the draft',()=>{
  const raw=createNaraTicketDraft(alice,'Acceso a mi equipo',now);
  assert.equal(parseNaraTicketDraft(raw,bob,now),null);
});
test('Expired, future and unsupported drafts are rejected',()=>{
  const raw=createNaraTicketDraft(alice,'Acceso a mi equipo',now);
  assert.equal(parseNaraTicketDraft(raw,alice,now+NARA_TICKET_DRAFT_TTL_MS+1),null);
  assert.equal(parseNaraTicketDraft(raw,alice,now-1),null);
  const invalid={...JSON.parse(raw),version:2};
  assert.equal(parseNaraTicketDraft(JSON.stringify(invalid),alice,now),null);
});
test('Malformed or oversized client data never reaches ticket form',()=>{
  assert.equal(parseNaraTicketDraft('{',alice,now),null);
  assert.equal(parseNaraTicketDraft('x'.repeat(1200),alice,now),null);
  assert.equal(parseNaraTicketDraft('null',alice,now),null);
  assert.equal(createNaraTicketDraft(alice,'',now),null);
  assert.equal(createNaraTicketDraft(alice,'x'.repeat(281),now),null);
  assert.equal(createNaraTicketDraft('not-a-user-id','Problema de cuenta',now),null);
});
test('Client draft only carries user, question, version and time, not credentials or authority',()=>{
  const data=JSON.parse(createNaraTicketDraft(alice,'Necesito soporte',now));
  assert.deepEqual(Object.keys(data).sort(),['createdAt','question','userId','version']);
  assert.ok(!('organizationId' in data) && !('role' in data) && !('ticketId' in data));
});

test('Legacy 0.1 drafts cannot inject detected credentials into the ticket form',()=>{
 const raw=JSON.stringify({version:1,userId:alice,question:'password: SuperSecret123',createdAt:now});
 assert.equal(parseNaraTicketDraft(raw,alice,now),null);
 assert.equal(createNaraTicketDraft(alice,'password: SuperSecret123',now),null);
});
