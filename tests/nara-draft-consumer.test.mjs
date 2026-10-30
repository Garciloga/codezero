import test from 'node:test';
import assert from 'node:assert/strict';
import {createNaraTicketDraft,NARA_TICKET_DRAFT_KEY,NARA_TICKET_DRAFT_TTL_MS} from '../lib/nara-ticket-draft.mjs';
import {consumeNaraTicketDraft,takeNaraTicketDraft} from '../lib/nara-draft-consumer.mjs';
const alice='00000000-0000-4000-8000-000000000001',bob='00000000-0000-4000-8000-000000000002',now=1793343600000;
const raw=createNaraTicketDraft(alice,'No puedo ingresar a mi cuenta',now,{
  details:['La aplicación no abre'],category:'cuenta',affectedModule:'account'
});
function memoryStore(initial=raw) {
 const data=new Map([[NARA_TICKET_DRAFT_KEY,initial]]);
 return {data,reads:0,deletions:0,
  getItem(k){this.reads++;return data.get(k)??null;},
  removeItem(k){this.deletions++;data.delete(k);}
 };
}
test('Explicit handoff fills a correctly scoped draft exactly once',()=>{
 const store=memoryStore();
 const result=consumeNaraTicketDraft(store,'#nara-draft',alice,now);
 assert.match(result.description,/La aplicación no abre/);
 assert.equal(result.category,'cuenta');
 assert.equal(store.data.has(NARA_TICKET_DRAFT_KEY),false);
 assert.equal(consumeNaraTicketDraft(store,'#nara-draft',alice,now),null);
});
test('An ordinary form visit deletes an abandoned draft without reading it',()=>{
 const store=memoryStore();
 const result=consumeNaraTicketDraft(store,'',alice,now);
 assert.equal(result,null);
 assert.equal(store.reads,0);
 assert.equal(store.deletions,1);
 assert.equal(store.data.has(NARA_TICKET_DRAFT_KEY),false);
});
test('Foreign-user, expired and tampered drafts are deleted and never shown',()=>{
 for(const [value,user,clock] of [
  [raw,bob,now],
  [raw,alice,now+NARA_TICKET_DRAFT_TTL_MS+1],
  ['{malformed',alice,now],
  [JSON.stringify({...JSON.parse(raw),question:['password',': ','fictional-placeholder-only'].join('')}),alice,now]
 ]){
   const store=memoryStore(value);
   assert.equal(consumeNaraTicketDraft(store,'#nara-draft',user,clock),null);
   assert.equal(store.data.size,0);
 }
});
test('A denied read or deletion fails closed rather than showing a reusable draft',()=>{
 for(const method of ['getItem','removeItem']){
  const store=memoryStore();
  store[method]=()=>{throw new Error('browser storage blocked')};
  assert.equal(consumeNaraTicketDraft(store,'#nara-draft',alice,now),null);
 }
});
test('An invalid intent fragment is never treated as a draft authorization',()=>{
 for(const hash of ['#NARA-DRAFT','#nara-draft-old','#nara-draft?token=abc',null,undefined,{}]){
  const store=memoryStore();
  assert.equal(consumeNaraTicketDraft(store,hash,alice,now),null);
  assert.equal(store.reads,0);
  assert.equal(store.data.size,0);
 }
});
test('The helper never stores or reuses the raw conversation after handoff',()=>{
 const store=memoryStore();
 const result=consumeNaraTicketDraft(store,'#nara-draft',alice,now);
 assert.equal(Object.isFrozen(result),true);
 assert.equal(store.data.size,0);
});

test('The form distinguishes a valid handoff, ordinary visit and unavailable draft',()=>{
 const good=takeNaraTicketDraft(memoryStore(),'#nara-draft',alice,now);
 assert.equal(good.status,'ready');
 assert.match(good.draft.description,/La aplicación no abre/);
 assert.deepEqual(takeNaraTicketDraft(memoryStore(),'',alice,now),{status:'not-requested',draft:null});
 assert.deepEqual(takeNaraTicketDraft(memoryStore(),'#nara-draft',bob,now),{status:'unavailable',draft:null});
});
test('A missing draft and blocked storage report unavailable without revealing content',()=>{
 const absent=memoryStore();absent.data.clear();
 assert.deepEqual(takeNaraTicketDraft(absent,'#nara-draft',alice,now),{status:'unavailable',draft:null});
 const denied=memoryStore();denied.getItem=()=>{throw new Error('storage blocked')};
 assert.deepEqual(takeNaraTicketDraft(denied,'#nara-draft',alice,now),{status:'unavailable',draft:null});
 assert.equal(JSON.stringify(takeNaraTicketDraft(denied,'#nara-draft',alice,now)).includes('La aplicación'),false);
});
test('The status helper never reads private content during ordinary navigation',()=>{
 const store=memoryStore(),outcome=takeNaraTicketDraft(store,'',alice,now);
 assert.equal(outcome.status,'not-requested');assert.equal(store.reads,0);assert.equal(store.data.size,0);
});
