import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {guidePages,guideUrl,ask} from './helpers/usage-guides-corpus.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {findVerifiedFaqIntent} from '../lib/nara/faq-intent-disambiguation.mjs';

const challenge=JSON.parse(readFileSync(
 new URL('../docs/nara/neural-challenge-v1.json',import.meta.url),'utf8'));
const guideBySlug=new Map(usageGuides.map(g=>[g.slug,g]));
const selected=challenge.cases.filter(c=>findVerifiedFaqIntent([],c.question)!==null);

test('21 challenge questions with documented ambiguities have source-bound routing',()=>{
 assert.equal(selected.length,21);
 assert.equal(new Set(selected.map(c=>findVerifiedFaqIntent([],c.question).ruleId)).size,21);
 for(const c of selected){
  const answer=ask(c.question),source=guideUrl(c.guide);
  const faq=guideBySlug.get(c.guide)?.faqs[c.faqIndex];
  assert.ok(faq,c.question);
  assert.equal(answer.status,'grounded_excerpt',c.question);
  assert.equal(answer.sources[0]?.url,source,c.question);
  assert.equal(answer.answer,faq.q+' '+faq.a,'must quote the exact expected FAQ');
  assert.ok(guidePages.find(p=>p.url===source)?.text.includes(answer.answer));
 }
});

test('the original frozen challenge still returns the expected exact FAQ for all 24',()=>{
 assert.equal(challenge.cases.length,24);
 for(const c of challenge.cases){
  const answer=ask(c.question);
  const faq=guideBySlug.get(c.guide)?.faqs[c.faqIndex];
  assert.ok(faq,c.question);
  assert.equal(answer.status,'grounded_excerpt',c.question);
  assert.equal(answer.sources[0]?.url,guideUrl(c.guide),c.question);
  assert.ok(answer.answer.includes(faq.q+' '+faq.a),
   'wrong or incomplete FAQ for '+c.question);
 }
});

test('removing a guide or specific FAQ from a routed case forces safe abstention',()=>{
 for(const c of selected){
  const selectedGuide=guideUrl(c.guide);
  const faq=guideBySlug.get(c.guide).faqs[c.faqIndex];
  const withoutGuide=guidePages.filter(p=>p.url!==selectedGuide);
  const missing=siteAnswerTrained(withoutGuide,c.question);
  assert.equal(missing.status,'insufficient_evidence','missing guide: '+c.question);
  assert.deepEqual(missing.sources,[]);
  const altered=guidePages.map(page=>page.url!==selectedGuide?page:
   {...page,text:page.text.split('\n').filter(line=>
    !line.startsWith(faq.q+' ')).join('\n')});
  const missingFaq=siteAnswerTrained(altered,c.question);
  assert.equal(missingFaq.status,'insufficient_evidence','missing FAQ: '+c.question);
  assert.deepEqual(missingFaq.sources,[]);
 }
});

test('nearby but different intents cannot be hijacked into an unrelated FAQ',()=>{
 const unrelated=[
  '¿Por qué no puedo resolver una solicitud de horas extra?',
  '¿Puedo recibir una alerta antes de exceder el límite de horas extra?',
  '¿Cómo establezco un periodo mínimo antes de pedir vacaciones?',
  '¿Cómo solicito vacaciones desde Pocket?',
  '¿Cómo reviso la asistencia de mi equipo?',
  '¿Quién inicia una solicitud de corrección de asistencia?',
  '¿Cómo pido horas extra?',
  '¿Cómo cancelo mis vacaciones?',
  '¿Cómo inicio sesión para recuperar mi contraseña?',
  '¿Cómo registro mi salida?',
  '¿Cómo firmo mis horas del periodo?',
  '¿Cómo busco el historial de asistencia en mi celular?',
  '¿Puedo subir un contrato a la carpeta de mi equipo?',
  '¿Cómo subo documentos al expediente de los empleados?',
  '¿Dónde veo la firma del contrato de mi equipo?',
  '¿Quién puede cerrar mi cuenta cuando cancelo el plan de pago?',
  '¿Qué empresas consultó Nara en mi cuenta?',
  '¿Puedo preguntar a Nara cuánto gano?',
  '¿Puedo consultar mi historial de asistencia?'
 ];
 for(const q of unrelated)assert.equal(findVerifiedFaqIntent(guidePages,q),null,q);
 assert.equal(ask(unrelated[0]).sources[0]?.url,
  guideUrl('horas-extra-y-correcciones-del-equipo'));
});

test('the eight negative challenge queries remain safely unanswered',()=>{
 for(const q of [...challenge.mustReject,...challenge.mustAbstain]){
  const answer=ask(q);
  assert.equal(answer.status,'insufficient_evidence',q);
  assert.deepEqual(answer.sources,[],q);
 }
});
