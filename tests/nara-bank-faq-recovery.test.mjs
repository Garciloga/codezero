import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {guidePages,guideUrl,ask} from './helpers/usage-guides-corpus.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {findVerifiedFaqIntent} from '../lib/nara/faq-intent-disambiguation.mjs';

const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));

const cases=[
 [44,'recuperar-contrasena','¿Por qué el enlace de recuperación no funciona?'],
 [61,'editar-perfil','¿Dónde está mi perfil?'],
 [241,'mis-documentos','¿Cómo subo un documento?'],
 [292,'corregir-asistencia','¿Quién aprueba mi corrección de asistencia?'],
 [381,'solicitar-horas-extra','¿Cómo pido horas extra?'],
 [385,'solicitar-horas-extra','¿Quién autoriza mis horas extra?'],
 [511,'politicas-time-off','¿Puedo configurar permisos con o sin saldo?'],
 [941,'organizacion-gratuita','¿Cómo mejoro mi organización a un plan de pago?']
];
const bySlug=new Map(usageGuides.map(g=>[g.slug,g]));

test('eight bank questions get their actual relevant FAQ, not just a page title',()=>{
 for(const [id,slug,faqQuestion] of cases){
  const question=bank.cases[id-1].question;
  const rule=findVerifiedFaqIntent(guidePages,question);
  assert.ok(rule?.faq,'no quoted FAQ for question '+id);
  const faq=bySlug.get(slug)?.faqs.find(f=>f.q===faqQuestion);
  assert.ok(faq,'no authored FAQ for question '+id);
  const result=ask(question);
  assert.equal(result.status,'grounded_excerpt','question '+id);
  assert.equal(result.sources[0]?.url,guideUrl(slug),'question '+id);
  assert.equal(result.answer,faq.q+' '+faq.a,'question '+id);
 }
});

test('missing quoted FAQ is not silently replaced by a plausible but wrong answer',()=>{
 for(const [id,slug,faqQuestion] of cases){
  const question=bank.cases[id-1].question;
  const withoutSource=guidePages.map(page=>page.url===guideUrl(slug)?
   {...page,text:page.text.split('\n').filter(line=>!line.startsWith(faqQuestion+' ')).join('\n')}:page);
  const answer=siteAnswerTrained(withoutSource,question);
  assert.equal(answer.status,'insufficient_evidence',question);
  assert.deepEqual(answer.sources,[]);
 }
});
