import test from 'node:test';
import assert from 'node:assert/strict';
import {guidePages,guideUrl,ask} from './helpers/usage-guides-corpus.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {findVerifiedFaqIntent} from '../lib/nara/faq-intent-disambiguation.mjs';

// These questions are in the frozen 24-case source challenge, not training data.
// They previously abstained or selected the wrong guide.
const cases=[
 {question:'¿Qué datos necesito para solicitar una corrección de asistencia?',
  slug:'corregir-asistencia',faq:'¿Cómo corrijo una checada que olvidé?',
  mustContain:/marca.*fecha.*hora.*motivo/i},
 {question:'¿A quién llega la solicitud de corrección de asistencia?',
  slug:'corregir-asistencia',faq:'¿Quién aprueba mi corrección de asistencia?',
  mustContain:/solicitud.*supervisor/i},
 {question:'¿Necesito iniciar sesión antes de enviar una pregunta a Nara?',
  slug:'preguntarle-a-nara',faq:'¿Cómo le pregunto algo a Nara?',
  mustContain:/necesitas iniciar sesi[oó]n/i},
 {question:'¿Qué debo confirmar cuando registro mi salida?',
  slug:'registrar-asistencia',faq:'¿Cómo registro mi salida?',
  mustContain:/Confirmar salida/i},
 {question:'¿En qué apartado confirmo que mis horas del periodo son correctas?',
  slug:'firmar-horas-periodo',faq:'¿Cómo firmo mis horas del periodo?',
  mustContain:/Firmar mis horas/i},
 {question:'¿Cómo abro el comprobante de un documento ya firmado?',
  slug:'comprobantes-de-firma',faq:'¿Dónde veo el comprobante de mi firma?',
  mustContain:/Firmas y acuses/i},
 {question:'¿Qué botón guarda un cambio de nombre en mi perfil?',
  slug:'editar-perfil',faq:'¿Cómo cambio mi nombre o el nombre de mi perfil?',
  mustContain:/Guardar nombre/i}
];

test('seven historically difficult support questions use the correct cited public FAQ',()=>{
 for(const c of cases){
  const answer=ask(c.question);
  assert.equal(answer.status,'grounded_excerpt',c.question);
  assert.equal(answer.sources[0]?.url,guideUrl(c.slug),c.question);
  assert.match(answer.answer,c.mustContain,c.question);
  const page=guidePages.find(p=>p.url===guideUrl(c.slug));
  assert.ok(page?.text.includes(answer.answer),'the answer must be a verbatim excerpt');
 }
});

test('absence of public guide/FAQ triggers abstention rather than wrong citation',()=>{
 for(const c of cases){
  const withoutGuide=guidePages.filter(p=>p.url!==guideUrl(c.slug));
  const a=siteAnswerTrained(withoutGuide,c.question);
  assert.equal(a.status,'insufficient_evidence','no guide: '+c.question);
  assert.deepEqual(a.sources,[]);
  const withoutFaq=guidePages.map(page=>page.url!==guideUrl(c.slug)?page:
   {...page,text:page.text.split('\n').filter(line=>!line.startsWith(c.faq+' ')).join('\n')});
  const b=siteAnswerTrained(withoutFaq,c.question);
  assert.equal(b.status,'insufficient_evidence','no FAQ: '+c.question);
  assert.deepEqual(b.sources,[]);
 }
});

test('intent routing is narrow: incidental words cannot redirect unrelated topics',()=>{
 const unrelated=[
  '¿Cómo pido horas extra?',
  '¿Cómo inicio sesión para recuperar mi contraseña?',
  '¿Quién configura las horas extra de un empleado?',
  '¿Qué empresas consultó Nara en mi cuenta?',
  '¿Quién inicia una solicitud de corrección de asistencia?',
  '¿Puedo preguntar a Nara cuánto gano?',
  '¿Cómo reviso una solicitud de vacaciones?',
  '¿Dónde está mi perfil?',
  '¿Cómo registro mi salida?',
  '¿Puedo consultar mi historial de asistencia?'
 ];
 for(const q of unrelated)assert.equal(findVerifiedFaqIntent(guidePages,q),null,q);
});

test('changed factual content cannot silently preserve a stale matched quote',()=>{
 const c=cases[0],url=guideUrl(c.slug);
 const modified=guidePages.map(p=>p.url===url?
  {...p,text:p.text.replace('la fecha y hora reales y el motivo','la información solicitada')}:p);
 const a=siteAnswerTrained(modified,c.question);
 assert.equal(a.status,'insufficient_evidence');
});
