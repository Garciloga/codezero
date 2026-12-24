import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ask,guideUrl} from './helpers/usage-guides-corpus.mjs';
import {publicAnswerTopicMismatch} from '../lib/nara/evidence-topic-guard.mjs';

const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));

// Independent from the 24-question development challenge. Each ID was
// investigated as a plausible-looking but topically wrong citation.
// #243 and #245 left this list in block 22: block 19 added FAQ for them
// (file size limit and documents per person) and they are tested below.
const knownWrongBeforeGuard=[
  21,22,30,36,38,62,101,242,301,314
];
// #281 left when panel-principal added «¿Cómo registro mi entrada desde Inicio?»; the guard accepts it (tested below).
// #93 left in block 23: main added the literal pedir-vacaciones FAQ «¿Dónde pido días libres o un permiso?».

test('10 verified cross-topic collisions do not become public answers',()=>{
 for(const id of knownWrongBeforeGuard){
  const row=bank.cases[id-1];
  assert.equal(row.id,id);
  const response=ask(row.question);
  assert.equal(response.status,'insufficient_evidence',
   'question #'+id+': '+row.question);
  assert.deepEqual(response.sources,[],'no unrelated citation #'+id);
 }
});

test('#281 is answered only by a guide that explains how to clock in',()=>{
 const answer=ask(bank.cases[280].question);
 assert.equal(answer.status,'grounded_excerpt');
 assert.ok([guideUrl('panel-principal'),guideUrl('registrar-asistencia')].includes(answer.sources[0]?.url));
 assert.match(answer.answer,/pulsa «Registrar entrada»/);
});

test('subjects outside Garciloga always abstain, even when everyday words match a guide',()=>{
 for(const question of ['¿Cuál fue el resultado del partido de futbol de ayer?','¿Puedes recomendar una inversión en criptomonedas?',
  '¿Me conviene comprar bitcoin?','¿Qué resultado tuvo el béisbol?']){
  const answer=ask(question);
  assert.equal(answer.status,'insufficient_evidence',question);
  assert.deepEqual(answer.sources,[],question);
 }
});

test('a valid existing FAQ answer is not suppressed just for sharing vocabulary',()=>{
 const examples=[
  ['¿Cómo pido vacaciones?','pedir-vacaciones'],
  ['¿Cómo subo un documento?','mis-documentos'],
  ['¿Cómo checo mi entrada?','registrar-asistencia'],
  ['¿Cómo pido horas extra?','solicitar-horas-extra'],
  ['¿Cómo recupero una contraseña olvidada?','recuperar-contrasena']
 ];
 for(const [question,slug] of examples){
  const answer=ask(question);
  assert.equal(answer.status,'grounded_excerpt',question);
  assert.equal(answer.sources[0]?.url,guideUrl(slug),question);
  assert.equal(publicAnswerTopicMismatch(question,answer),null);
 }
});

test('material mismatches fail closed; numbers in unrelated answers do not count',()=>{
 const hit=(q,slug,answer)=>
  publicAnswerTopicMismatch(q,{status:'grounded_excerpt',
   answer,sources:[{url:guideUrl(slug)}]});
 assert.equal(hit('¿Cómo creo una cuenta nueva en Garciloga?',
  'politicas-time-off','Cómo crear una política de vacaciones'),'account-registration-source');
 assert.equal(hit('¿Cómo creo un horario laboral para mi equipo?',
  'carpetas-y-documentos-del-equipo','Cómo crear una carpeta'),'work-schedules-source');
 assert.equal(hit('¿Qué tipos de documentos se pueden guardar?',
  'notificaciones-y-avisos','Configura tus notificaciones'),'document-management-source');
 assert.equal(hit('¿Cuál es el tamaño máximo permitido por archivo?',
  'mis-documentos','Depende del rol. 5 opciones disponibles'),
  'document-file-limit-needs-number');
 assert.equal(hit('¿Cuál es el tamaño máximo permitido por archivo?',
  'mis-documentos','El límite es 5 MB.'),null);
 assert.equal(hit('¿Qué tipos de documentos se pueden guardar?',
  'mis-documentos','Consulta los documentos.'),null);
});

test('abstentions and missing results remain unchanged by the guard',()=>{
 assert.equal(publicAnswerTopicMismatch('¿Cómo crear una cuenta?',{
  status:'insufficient_evidence',answer:'Sin evidencia',sources:[]}),null);
});

test('signed-document proof cannot be confused with the general team archiver',()=>{
 const question='¿Dónde está la evidencia de un documento que firmé?';
 const wrong={
  status:'grounded_excerpt',
  answer:'En el archivero puedes ver documentos.',
  sources:[{url:guideUrl('carpetas-y-documentos-del-equipo')}]
 };
 assert.equal(publicAnswerTopicMismatch(question,wrong),
  'signed-document-proof-needs-receipt');
 const receipt={...wrong,sources:[{url:guideUrl('comprobantes-de-firma')}]};
 assert.equal(publicAnswerTopicMismatch(question,receipt),null);
 assert.equal(ask(question).status,'insufficient_evidence');
});

test('general new platform alerts cannot cite attendance-policy configuration',()=>{
 const question='¿Dónde veo las alertas nuevas de la plataforma?';
 const wrong={
  status:'grounded_excerpt',answer:'En la configuración activa las alertas.',
  sources:[{url:guideUrl('configurar-asistencia-y-horas-extra')}]
 };
 assert.equal(publicAnswerTopicMismatch(question,wrong),
  'general-notifications-not-attendance-configuration');
 assert.equal(publicAnswerTopicMismatch(question,{
  ...wrong,sources:[{url:guideUrl('notificaciones-y-avisos')}] 
 }),null);
 assert.equal(ask(question).status,'insufficient_evidence');
});

test('source guards do not silence documented actions for the right guides',()=>{
 for(const [question,slug] of [
  ['¿Dónde veo el comprobante de mi firma?','comprobantes-de-firma'],
  ['¿Dónde veo mis notificaciones y avisos pendientes?','notificaciones-y-avisos'],
  ['¿Cómo configuro quién aprueba las horas extra?','configurar-asistencia-y-horas-extra']
 ]){
  const result=ask(question);
  assert.equal(result.status,'grounded_excerpt',question);
  assert.equal(result.sources[0]?.url,guideUrl(slug),question);
 }
});

test('block 19 FAQ for #243 and #245 answer primarily from their document guides',()=>{
 for(const [id,slug] of [[243,'mis-documentos'],[245,'carpetas-y-documentos-del-equipo']]){
  const response=ask(bank.cases[id-1].question);
  assert.equal(response.status,'grounded_excerpt','#'+id);
  assert.equal(response.sources[0].url,guideUrl(slug),'#'+id);
 }
});

test('#93 now answers from the literal pedir-vacaciones FAQ merged from main',()=>{
 const response=ask(bank.cases[92].question);
 assert.equal(response.status,'grounded_excerpt');
 assert.equal(response.sources[0].url,guideUrl('pedir-vacaciones'));
 assert.match(response.answer,/Time Off/);
});
