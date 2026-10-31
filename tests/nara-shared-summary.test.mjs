import test from 'node:test';
import assert from 'node:assert/strict';
import {createNaraSharedSummary} from '../lib/nara-shared-summary.mjs';
import {stageNaraTicketHandoff} from '../lib/nara-handoff.mjs';
import {parseNaraTicketDraft,NARA_TICKET_DRAFT_KEY} from '../lib/nara-ticket-draft.mjs';
import {inspectNaraSensitiveDetails} from '../lib/nara-privacy-check.mjs';
const user='00000000-0000-4000-8000-000000000001',now=1793343600000;
const summary={question:'Necesito ayuda con Android',details:['La pantalla se cierra','Mi contraseña: SuperSecret123','Reinicié el teléfono'],routing:{category:'tecnico',affectedModule:'android'}};
function storage(){const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};}
test('Sharing selected non-sensitive details does not copy excluded sensitive content',()=>{
 const shared=createNaraSharedSummary(summary,[1]);
 assert.deepEqual(shared.details,['La pantalla se cierra','Reinicié el teléfono']);
 assert.equal(inspectNaraSensitiveDetails([shared.question,...shared.details]).length,0);
 const store=storage();
 assert.deepEqual(stageNaraTicketHandoff(store,user,shared,now),{ok:true,reason:null});
 const raw=store.getItem(NARA_TICKET_DRAFT_KEY);
 assert.ok(!raw.includes('SuperSecret123'));
 const parsed=parseNaraTicketDraft(raw,user,now);
 assert.match(parsed.description,/Reinicié el teléfono/);
 assert.doesNotMatch(parsed.description,/contraseña|SuperSecret/i);
});
test('Including a sensitive detail still prevents handoff, even if marked as approved',()=>{
 const store=storage();
 assert.deepEqual(stageNaraTicketHandoff(store,user,createNaraSharedSummary(summary,[]),now),{ok:false,reason:'sensitive'});
 assert.equal(store.getItem(NARA_TICKET_DRAFT_KEY),null);
});
test('Customers may omit all optional details but cannot silently omit the original question',()=>{
 const shared=createNaraSharedSummary(summary,[0,1,2]);
 assert.equal(shared.question,summary.question);
 assert.deepEqual(shared.details,[]);
 assert.equal(Object.isFrozen(shared),true);
 assert.equal(Object.isFrozen(shared.details),true);
});
test('Malformed omitted indexes fail closed instead of silently re-adding a message',()=>{
 for(const indexes of [[-1],[3],[0.2],['1'],[NaN],null,{}])
   assert.equal(createNaraSharedSummary(summary,indexes),null,JSON.stringify(indexes));
 assert.equal(createNaraSharedSummary({...summary,details:['']},[]),null);
 assert.deepEqual(createNaraSharedSummary(summary,[0,0]).details,summary.details.slice(1));
});
test('The original conversation is never mutated or erased by sharing choices',()=>{
 const before=JSON.stringify(summary);
 const shared=createNaraSharedSummary(summary,[0,2]);
 assert.deepEqual(shared.details,['Mi contraseña: SuperSecret123']);
 assert.equal(JSON.stringify(summary),before);
});

test('Excluded detail never influences the category or module sent to support',()=>{
 const onlyFromDetail={
  question:'Necesito orientación sobre una dificultad',
  details:['El problema ocurre al descargar mi factura'],
  routing:{category:'facturacion',affectedModule:'billing',label:'Facturación'}
 };
 const included=createNaraSharedSummary(onlyFromDetail,[]);
 assert.equal(included.routing?.affectedModule,'billing');
 const excluded=createNaraSharedSummary(onlyFromDetail,[0]);
 assert.deepEqual(excluded.details,[]);
 assert.equal(excluded.routing,null);
 const store=storage();
 assert.equal(stageNaraTicketHandoff(store,user,excluded,now).ok,true);
 const result=parseNaraTicketDraft(store.getItem(NARA_TICKET_DRAFT_KEY),user,now);
 assert.equal(result.category,null);
 assert.equal(result.affectedModule,null);
 assert.doesNotMatch(JSON.stringify(result),/factur|billing/i);
});
test('Untrusted preexisting routing cannot override the selected transcript',()=>{
 const forged={
   question:'La aplicación Android se cierra cuando la abro',
   details:['Mi factura llega tarde'],
   routing:{category:'cuenta',affectedModule:'account',label:'Cuenta y acceso'}
 };
 const withoutBilling=createNaraSharedSummary(forged,[0]);
 assert.equal(withoutBilling.routing?.affectedModule,'android');
 assert.equal(withoutBilling.routing?.category,'tecnico');
 assert.equal(Object.isFrozen(withoutBilling),true);
 assert.equal(JSON.stringify(withoutBilling).includes('factura'),false);
});
