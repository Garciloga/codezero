import test from 'node:test';
import assert from 'node:assert/strict';
import {stageNaraTicketHandoff} from '../lib/nara-handoff.mjs';
import {NARA_TICKET_DRAFT_KEY,parseNaraTicketDraft} from '../lib/nara-ticket-draft.mjs';
const alice='00000000-0000-4000-8000-000000000001',bob='00000000-0000-4000-8000-000000000002';
const now=1793343600000;
const summary={question:'No puedo iniciar sesión',details:['Intenté recuperar el acceso'],routing:{category:'cuenta',affectedModule:'account',label:'Cuenta y acceso'}};
function memoryStorage(){
 const values=new Map();
 return {values,getItem(k){return values.has(k)?values.get(k):null},
   setItem(k,v){values.set(k,String(v))},removeItem(k){values.delete(k)}};
}
test('The ticket form receives a verified, owner-scoped draft only after staging succeeds',()=>{
 const store=memoryStorage();
 const result=stageNaraTicketHandoff(store,alice,summary,now);
 assert.deepEqual(result,{ok:true,reason:null});
 const prepared=parseNaraTicketDraft(store.getItem(NARA_TICKET_DRAFT_KEY),alice,now);
 assert.match(prepared.description,/Intenté recuperar el acceso/);
 assert.equal(prepared.category,'cuenta');
 assert.equal(parseNaraTicketDraft(store.getItem(NARA_TICKET_DRAFT_KEY),bob,now),null);
});
test('Every new handoff replaces a stale draft instead of leaking a prior query',()=>{
 const store=memoryStorage();
 store.setItem(NARA_TICKET_DRAFT_KEY,'stale private transcript');
 assert.equal(stageNaraTicketHandoff(store,alice,summary,now).ok,true);
 assert.ok(!store.getItem(NARA_TICKET_DRAFT_KEY).includes('stale private transcript'));
});
test('Blocked browser storage fails closed and does not claim the draft was prepared',()=>{
 const store={setItem(){throw Error('quota exceeded')},getItem(){return null},removeItem(){}};
 assert.deepEqual(stageNaraTicketHandoff(store,alice,summary,now),{ok:false,reason:'unavailable'});
});
test('An unreadable or altered draft fails closed and removes the draft',()=>{
 const store=memoryStorage();
 store.getItem=()=>null;
 assert.deepEqual(stageNaraTicketHandoff(store,alice,summary,now),{ok:false,reason:'unavailable'});
 assert.equal(store.values.has(NARA_TICKET_DRAFT_KEY),false);
});
test('Sensitive messages cannot be staged, even if the caller forgets to check privacy warnings',()=>{
 const store=memoryStorage();
 store.setItem(NARA_TICKET_DRAFT_KEY,'stale');
 const unsafe={...summary,details:['Mi contraseña: SuperSecret123']};
 assert.deepEqual(stageNaraTicketHandoff(store,alice,unsafe,now),{ok:false,reason:'sensitive'});
 assert.equal(store.getItem(NARA_TICKET_DRAFT_KEY),null);
 assert.ok(!JSON.stringify(stageNaraTicketHandoff(store,alice,unsafe,now)).includes('SuperSecret123'));
});
test('Invalid identities and malformed summaries cannot create an ostensibly ready handoff',()=>{
 const store=memoryStorage();
 for (const [who,data] of [[null,summary],['not-a-uuid',summary],[alice,{...summary,details:['x'.repeat(281)]}],[alice,null]]){
   const result=stageNaraTicketHandoff(store,who,data,now);
   assert.equal(result.ok,false);
   assert.equal(store.getItem(NARA_TICKET_DRAFT_KEY),null);
 }
});
