import test from 'node:test';
import assert from 'node:assert/strict';
import {createNaraTicketDraft,parseNaraTicketDraft,NARA_TICKET_DRAFT_TTL_MS} from '../lib/nara-ticket-draft.mjs';
const alice='00000000-0000-4000-8000-000000000001',bob='00000000-0000-4000-8000-000000000002',now=1793343600000;
test('Nara 0.2 creates a scoped, reviewable ticket summary and routing hints',()=>{
  const raw=createNaraTicketDraft(alice,'No puedo entrar',now,{details:['Intenté acceder','Me marca error'],category:'cuenta',affectedModule:'account'});
  const saved=JSON.parse(raw);
  assert.deepEqual(Object.keys(saved).sort(),['affectedModule','category','createdAt','details','question','userId','version']);
  assert.equal(saved.version,2);
  const parsed=parseNaraTicketDraft(raw,alice,now);
  assert.equal(parsed.category,'cuenta');
  assert.equal(parsed.affectedModule,'account');
  assert.match(parsed.description,/Intenté acceder/);
  assert.match(parsed.description,/Me marca error/);
  assert.equal(Object.isFrozen(parsed),true);
});
test('Nara rejects other accounts and expired 0.2 drafts',()=>{
  const raw=createNaraTicketDraft(alice,'Mi cuenta',now,{details:[],category:null,affectedModule:null});
  assert.equal(parseNaraTicketDraft(raw,bob,now),null);
  assert.equal(parseNaraTicketDraft(raw,alice,now+NARA_TICKET_DRAFT_TTL_MS+1),null);
});
test('Nara refuses injected classification, unknown modules and oversize details',()=>{
  assert.equal(createNaraTicketDraft(alice,'Mi cuenta',now,{details:[],category:'owner',affectedModule:'account'}),null);
  assert.equal(createNaraTicketDraft(alice,'Mi cuenta',now,{details:[],category:'cuenta',affectedModule:'secret-admin'}),null);
  assert.equal(createNaraTicketDraft(alice,'Mi cuenta',now,{details:['x'.repeat(281)],category:null,affectedModule:null}),null);
  const raw=createNaraTicketDraft(alice,'Mi cuenta',now,{details:[],category:null,affectedModule:null});
  assert.equal(parseNaraTicketDraft(JSON.stringify({...JSON.parse(raw),affectedModule:'security_key'}),alice,now),null);
});
test('Legacy drafts still display and a version-only edit is invalid',()=>{
  const raw=createNaraTicketDraft(alice,'Problema de acceso',now);
  assert.match(parseNaraTicketDraft(raw,alice,now).description,/Nara 0.1/);
  assert.equal(parseNaraTicketDraft(JSON.stringify({...JSON.parse(raw),version:2}),alice,now),null);
});

test('Tampering with an otherwise valid 0.2 draft cannot insert detected secrets',()=>{
 const safe=createNaraTicketDraft(alice,'Android no abre',now,{details:['Falla en inicio'],category:'tecnico',affectedModule:'android'});
 assert.ok(safe);
 const injected={...JSON.parse(safe),details:['token: 1234567890ABCDEF']};
 assert.equal(parseNaraTicketDraft(JSON.stringify(injected),alice,now),null);
 assert.equal(createNaraTicketDraft(alice,'Android no abre',now,{details:['token: 1234567890ABCDEF'],category:'tecnico',affectedModule:'android'}),null);
});
