import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ask,guideUrl} from './helpers/usage-guides-corpus.mjs';
import {publicAnswerTopicMismatch} from '../lib/nara/evidence-topic-guard.mjs';

const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));

// Independent from the 24-question development challenge. Each ID was
// investigated as a plausible-looking but topically wrong citation.
const knownWrongBeforeGuard=[
  21,22,30,36,38,62,93,101,242,243,245,281,301,314
];

test('14 verified cross-topic collisions do not become public answers',()=>{
 for(const id of knownWrongBeforeGuard){
  const row=bank.cases[id-1];
  assert.equal(row.id,id);
  const response=ask(row.question);
  assert.equal(response.status,'insufficient_evidence',
   'question #'+id+': '+row.question);
  assert.deepEqual(response.sources,[],'no unrelated citation #'+id);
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
