import test from 'node:test';
import assert from 'node:assert/strict';
import {guidePages,guideUrl,ask} from './helpers/usage-guides-corpus.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {findVerifiedFaqIntent} from '../lib/nara/faq-intent-disambiguation.mjs';

const cases=[
 {question:'¿Qué datos necesito para solicitar una corrección de asistencia?',
  slug:'corregir-asistencia',mustContain:/marca.*fecha.*hora.*motivo/i},
 {question:'¿A quién llega la solicitud de corrección de asistencia?',
  slug:'corregir-asistencia',mustContain:/solicitud.*supervisor/i},
 {question:'¿Necesito iniciar sesión antes de enviar una pregunta a Nara?',
  slug:'preguntarle-a-nara',mustContain:/necesitas iniciar sesi[oó]n/i}
];

test('three previously wrong citations now point to exact public guide FAQs',()=>{
 for(const c of cases){
  const result=ask(c.question);
  assert.equal(result.status,'grounded_excerpt',c.question);
  assert.equal(result.sources[0]?.url,guideUrl(c.slug),c.question);
  assert.match(result.answer,c.mustContain,c.question);
  const page=guidePages.find(p=>p.url===guideUrl(c.slug));
  assert.ok(page?.text.includes(result.answer),'the returned excerpt must be quoted verbatim');
 }
});

test('known intents remain source-bound: absent or edited FAQs never fabricate an answer',()=>{
 for(const c of cases){
  const missingGuide=guidePages.filter(page=>page.url!==guideUrl(c.slug));
  const absent=siteAnswerTrained(missingGuide,c.question);
  assert.equal(absent.status,'insufficient_evidence');
  assert.deepEqual(absent.sources,[]);
  const broken=guidePages.map(page=>page.url===guideUrl(c.slug)?
   {...page,text:page.text.replace(
    /[^\n]*¿(?:Cómo corrijo una checada que olvidé|Quién aprueba mi corrección de asistencia|Cómo le pregunto algo a Nara)\?[^\n]*/gu,
    '')}:page);
  const edited=siteAnswerTrained(broken,c.question);
  assert.equal(edited.status,'insufficient_evidence',c.question);
 }
});

test('route applies to precise public support intents, not generic words or private prompts',()=>{
 const unrelated=[
  '¿Cómo pido horas extra?',
  '¿Cómo inicio sesión para recuperar mi contraseña?',
  '¿Quién configura las horas extra de un empleado?',
  '¿Qué empresas consultó Nara en mi cuenta?',
  '¿Quién inicia una solicitud de corrección de asistencia?',
  '¿Puedo preguntar a Nara cuánto gano?',
  '¿Cómo reviso una solicitud de vacaciones?'
 ];
 for(const q of unrelated)assert.equal(findVerifiedFaqIntent(guidePages,q),null,q);
});

test('future FAQ edits can only be accepted after matching all required facts',()=>{
 const q=cases[0].question,url=guideUrl(cases[0].slug);
 const changed=guidePages.map(page=>page.url===url?
  {...page,text:page.text.replace('la fecha y hora reales y el motivo','la información solicitada')}:page);
 const r=siteAnswerTrained(changed,q);
 assert.equal(r.status,'insufficient_evidence');
});
