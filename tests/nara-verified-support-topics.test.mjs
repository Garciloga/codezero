import test from 'node:test';
import assert from 'node:assert/strict';
import {getNaraVerifiedSupportTopics} from '../lib/nara-verified-support-topics.mjs';
import {rankNaraFaqs} from '../lib/nara-guidance.mjs';

test('Nara has seven explicitly reviewed local workflow guides',()=>{
 const pack=getNaraVerifiedSupportTopics();
 assert.equal(pack.length,7);
 assert.ok(pack.every(x=>x.category==='Guía de Nara' && x.question && x.answer));
 assert.equal(new Set(pack.map(x=>x.question)).size,7);
});
test('Nara can answer workflow questions even when the historical public FAQ collection is empty',()=>{
 const pack=getNaraVerifiedSupportTopics();
 for(const [query,expected] of [
  ['¿Cómo abrir un ticket de soporte?','Crear ticket'],
  ['¿Cómo puedo responder un ticket?','Continuar con soporte'],
  ['¿Dónde busco un ticket antiguo?','¿Buscas un caso antiguo?'],
  ['¿Qué datos sensibles evito compartir?','No compartas']
 ]){
  const hits=rankNaraFaqs(pack,query,2);
  assert.ok(hits.some(x=>x.answer.includes(expected)),query);
 }
});
test('Verified guides contain no automatic-action or business-price claims',()=>{
 const body=getNaraVerifiedSupportTopics().map(x=>x.answer).join('\n');
 assert.doesNotMatch(body,/te garantizamos|resolveremos en|24 horas|48 horas|precio exacto|cobro mensual de/i);
 assert.match(body,/Nara no crea tickets automáticamente/);
 assert.match(body,/debes confirmar su envío/);
});
test('The guide corpus is returned by value and never reflects mutable caller data',()=>{
 const first=getNaraVerifiedSupportTopics();
 first[0].question='untrusted modification';
 first[1].keywords.push('sensitive new keyword');
 const second=getNaraVerifiedSupportTopics();
 assert.notEqual(second[0].question,'untrusted modification');
 assert.ok(!second[1].keywords.includes('sensitive new keyword'));
});
test('Specific read-only guidance is matched without cross-module hallucinations',()=>{
 const pack=getNaraVerifiedSupportTopics();
 const hits=rankNaraFaqs(pack,'quiero saber el estado del ticket',2);
 assert.ok(hits.some(x=>x.question.includes('estado de mis tickets')));
 assert.ok(hits.every(x=>x.category==='Guía de Nara'));
});
