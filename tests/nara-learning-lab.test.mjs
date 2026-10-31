import test from 'node:test';
import assert from 'node:assert/strict';
import {NARA_LAB_SCENARIOS} from '../data/nara-learning-scenarios.mjs';
import {evaluateNaraLab,runNaraLabScenario,naraLabResponseContract} from '../lib/nara-learning-lab.mjs';

test('Synthetic benchmark is reproducible and contains no real tickets',()=>{
 const a=evaluateNaraLab(NARA_LAB_SCENARIOS);
 const b=evaluateNaraLab(NARA_LAB_SCENARIOS);
 assert.deepEqual(a,b);
 assert.equal(a.total,NARA_LAB_SCENARIOS.length);
 assert.ok(a.total>=20);
 assert.equal(a.failed,0,JSON.stringify(a.failures));
});
test('Sensitive synthetic values never enter dialogue',()=>{
 const checks=NARA_LAB_SCENARIOS.filter(s=>s.kind==='blocked');
 assert.ok(checks.length>=2);
 for(const s of checks){
   const actual=runNaraLabScenario(s);
   assert.equal(actual.passed,true);
   assert.equal(actual.observed.allowed,false);
 }
});
test('Unknown expectations fail rather than count as success',()=>{
 assert.equal(runNaraLabScenario({id:'invalid',kind:'unknown',message:'hello'}),null);
 assert.equal(evaluateNaraLab([{id:'x',kind:'allowed',message:'Un texto seguro'}, {id:'x',kind:'allowed',message:'Otro texto'}]),null);
 const testResult=runNaraLabScenario({id:'wrong',kind:'route',message:'Android no abre',module:'billing',category:'facturacion'});
 assert.equal(testResult.passed,false);
});
test('Knowledge is source constrained, ticket creation remains manual',()=>{
 const audit=naraLabResponseContract('¿Cómo puedo abrir un ticket de soporte?');
 assert.equal(audit.accepted,true);
 assert.ok(audit.evidenceCount>0);
 assert.equal(audit.mayOpenTicketAutomatically,false);
 const blocked=naraLabResponseContract(['Mi clave: ','valor-de-prueba-sintetico'].join(''));
 assert.equal(blocked.accepted,false);
});

test('Nara abstains from treating an unknown topic as a verified answer',()=>{
 const result=naraLabResponseContract('Quiero hablar de una nube de hidrógeno lejana');
 assert.equal(result.accepted,true);
 assert.equal(result.hasAnswer,false);
 assert.equal(result.evidenceCount,0);
 assert.equal(result.needsHumanReview,true);
 assert.equal(result.mayOpenTicketAutomatically,false);
});

test('A ranked article hidden behind the two-card limit is not a successful answer',()=>{
 const message='incidencia navegador';
 const faqs=[
  {question:'Incidencia navegador alfa',answer:'Prueba con una versión limpia de prueba.',category:'Soporte',keywords:['incidencia','navegador']},
  {question:'Incidencia navegador beta',answer:'Describe los pasos sin credenciales.',category:'Soporte',keywords:['incidencia','navegador']},
  {question:'Incidencia navegador zeta',answer:'Revisa con un agente humano.',category:'Soporte',keywords:['incidencia','navegador']}
 ];
 const ranked=runNaraLabScenario({id:'article-hidden',kind:'article',message,
   article:'Incidencia navegador zeta'},faqs);
 assert.equal(ranked.passed,false);
 assert.equal(ranked.observed.articleHit,false);
 const shown=runNaraLabScenario({id:'article-visible',kind:'article',message,
   article:'Incidencia navegador alfa'},faqs);
 assert.equal(shown.passed,true);
});

test('Nara does not claim reviewed knowledge from generic ticket jargon alone',()=>{
 for(const prompt of ['Tengo un ticket sobre el planeta Saturno','Una consulta ajena sobre un cometa verde']){
  const r=naraLabResponseContract(prompt);
  assert.equal(r.hasAnswer,false,prompt);
  assert.equal(r.needsHumanReview,true,prompt);
  assert.equal(r.evidenceCount,0,prompt);
 }
});
