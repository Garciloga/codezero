import test from 'node:test';
import assert from 'node:assert/strict';
import {rankNaraFaqs, normalizeNaraText} from '../lib/nara-guidance.mjs';

const faqs = [
  {question:'Recuperar contraseña de acceso',answer:'Utiliza el formulario de recuperación.',category:'Cuenta y acceso',keywords:['login','contraseña']},
  {question:'Cómo revisar mis certificados',answer:'Abre la sección Certificados.',category:'Certificados',keywords:['diploma']},
  {question:'Consultar facturación y plan',answer:'Consulta la sección de facturación.',category:'Planes y facturación',keywords:['pagos']}
];
test('Nara solo devuelve respuestas presentes en la base publicada',()=>{
  assert.equal(rankNaraFaqs(faqs,'Necesito recuperar mi contraseña')[0].answer,faqs[0].answer);
});
test('Nara no inventa respuestas cuando no tiene coincidencia',()=>{
  assert.deepEqual(rankNaraFaqs(faqs,'ovni extraterrestre'),[]);
});
test('Nara normaliza acentos y prioriza el título y sus palabras clave',()=>{
  assert.equal(normalizeNaraText('CONTRASEÑA'),'contrasena');
  assert.equal(rankNaraFaqs(faqs,'¿Dónde encuentro mis diplomas?')[0].question,faqs[1].question);
});
test('Nara rechaza entradas excesivas y consultas vacías',()=>{
  assert.deepEqual(rankNaraFaqs(faqs,'a'.repeat(301)),[]);
  assert.deepEqual(rankNaraFaqs(faqs,'¿y si no?'),[]);
});
test('Nara respeta el límite de resultados',()=>{
  assert.equal(rankNaraFaqs(faqs,'acceso certificados plan',2).length,2);
});

test('Nara does not suggest an unrelated FAQ from answer text alone',()=>{
  const unrelated=[{question:'Certificados',answer:'Si tienes problemas de acceso abre un ticket.',category:'Certificados',keywords:['diploma']}];
  assert.deepEqual(rankNaraFaqs(unrelated,'problemas de acceso'),[]);
});
test('Nara never matches a token only because it appears in a longer unrelated word',()=>{
  const unrelated=[{question:'Plantillas',answer:'Modelos de documento.',category:'Recursos',keywords:[]}];
  assert.deepEqual(rankNaraFaqs(unrelated,'plan'),[]);
});

test('Generic support words alone do not trigger unrelated topics',()=>{
 const articles=[
  {question:'¿Cómo puedo abrir un ticket de soporte?',answer:'Revisa el formulario de tickets.',category:'Guía',keywords:['crear ticket','abrir ticket']},
  {question:'¿Cómo corrijo mi consulta?',answer:'Cambia el mensaje antes de enviar.',category:'Guía',keywords:['consulta','corregir consulta']}
 ];
 for(const prompt of ['Tengo un ticket sobre el planeta Saturno',
   'Una consulta ajena sobre un cometa verde','Casos de una estrella lejana']){
   assert.deepEqual(rankNaraFaqs(articles,prompt),[],prompt);
 }
 assert.ok(rankNaraFaqs(articles,'¿Cómo puedo abrir un ticket de soporte?').length>0);
 assert.ok(rankNaraFaqs(articles,'¿Cómo corrijo mi consulta?').length>0);
});
