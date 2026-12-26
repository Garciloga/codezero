import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeNaraTicketStatuses} from '../lib/nara-ticket-status.mjs';
import {isNaraTicketStatusQuestion,getNaraConversationTurn} from '../lib/nara-dialogue.mjs';

test('Nara only returns minimal ticket identity and verified status (no descriptions)',()=>{
 const input=[
  {id:4,status:'in_progress',subject:'Confidencial',description:'Nunca mostrar',user_id:'secret'},
  {id:5,status:'waiting_user',subject:'Otro secreto',messages:[{body:'Private'}]},
  {id:6,status:'closed',privateCompanyId:'secret'},
  {id:7,status:'open',subject:'Truncated'}
 ];
 const result=normalizeNaraTicketStatuses(input);
 assert.deepEqual(result,[
  {id:4,status:'En atención',nextStep:'El equipo está atendiendo el caso. Puedes consultar el historial; aún no hay un plazo confirmado.',needsReply:false},
  {id:5,status:'Esperando tu respuesta',nextStep:'El equipo espera tu respuesta. Revisa la conversación y responde desde el caso.',needsReply:true},
  {id:6,status:'Cerrado',nextStep:'Este caso está cerrado. Puedes revisar el historial o iniciar una nueva consulta si necesitas más ayuda.',needsReply:false}
 ]);
 assert.deepEqual(Object.keys(result[0]).sort(),['id','needsReply','nextStep','status']);
 assert.ok(!JSON.stringify(result).includes('Confidencial'));
});
test('All current database support ticket statuses have explicit and truthful labels',()=>{
 const labels=normalizeNaraTicketStatuses([
  {id:1,status:'open'},{id:2,status:'resolved'},{id:3,status:'unknown_new'}
 ]);
 assert.deepEqual(labels.map(x=>x.status),['Abierto','Resuelto','Estado no disponible']);
});
test('Invalid or anonymous data cannot create status links',()=>{
 assert.deepEqual(normalizeNaraTicketStatuses(null),[]);
 assert.deepEqual(normalizeNaraTicketStatuses([{id:'3',status:'open'},{id:-1,status:'closed'},{id:1.5,status:'open'},{id:4,status:null}]),[]);
});
test('Nara understands a request to check ticket status without claiming a ticket exists',()=>{
 assert.equal(isNaraTicketStatusQuestion('¿Cómo va mi ticket?'),true);
 assert.equal(isNaraTicketStatusQuestion('Quiero consultar el estado de mis casos'),true);
 assert.equal(isNaraTicketStatusQuestion('No puedo entrar a Prisma'),false);
 assert.equal(isNaraTicketStatusQuestion('x'.repeat(281)),false);
 const turn=getNaraConversationTurn(['¿Cómo va mi ticket?'],[]);
 assert.match(turn.response,/Seguimiento de mis casos/);
 assert.equal(turn.articles.length,0);
 assert.equal(turn.routing,null);
 assert.doesNotMatch(turn.response,/tu caso está abierto|el ticket ya se creó/);
});

test('Ticket-state conversations do not fabricate another support diagnosis',()=>{
 const result=getNaraConversationTurn(['¿Cómo va mi ticket?'],[]);
 assert.equal(result.complete,true);
 assert.match(result.response,/No cambio estados/);
 assert.match(result.question,/historial/);
 assert.deepEqual(result.articles,[]);
});

test('Only waiting_user requires a response',()=>{
 const cases=normalizeNaraTicketStatuses([{id:21,status:'waiting_user'},{id:22,status:'resolved'},{id:23,status:'unknown_new'}]);
 assert.deepEqual(cases.map(c=>c.needsReply),[true,false,false]);
});

test('Every known status has a safe next step and never invents promised deadlines',()=>{
  const states=['open','in_progress','waiting_user','resolved','closed'];
  const rows=states.map((status,index)=>({id:index+1,status}));
  const result=rows.map(row=>normalizeNaraTicketStatuses([row])[0]);
  for (const item of result){
    assert.equal(typeof item.nextStep,'string');
    assert.ok(item.nextStep.length>20);
    assert.doesNotMatch(item.nextStep,/\b(?:24 horas|48 horas|mañana|en una hora|garantizado)\b/i);
  }
  assert.match(result[0].nextStep,/registrada/);
  assert.match(result[1].nextStep,/plazo confirmado/);
  assert.match(result[2].nextStep,/responde desde el caso/);
  assert.match(result[3].nextStep,/figura como resuelto/);
  assert.match(result[4].nextStep,/cerrado/);
});
test('Unknown status strings and inherited keys fail closed',()=>{
  for(const state of ['not-a-real-status','__proto__','constructor','toString']){
    const [item]=normalizeNaraTicketStatuses([{id:77,status:state,description:'private'}]);
    assert.equal(item.status,'Estado no disponible');
    assert.equal(item.nextStep,'No puedo interpretar el estado actual. Abre el caso para consultar el historial.');
    assert.equal(item.needsReply,false);
    assert.equal(typeof item.status,'string');
    assert.ok(!JSON.stringify(item).includes('private'));
  }
});
