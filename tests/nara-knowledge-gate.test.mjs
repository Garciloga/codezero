import test from 'node:test';
import assert from 'node:assert/strict';
import {filterNaraApprovedFaqs,isNaraApprovedFaq,naraApprovedSlugList} from '../lib/nara-knowledge-gate.mjs';

const safe = {
  slug:'practica-seguridad',
  question:'¿Puedo pegar credenciales o datos de clientes?',
  answer:'Usa únicamente datos ficticios. No introduzcas contraseñas, tokens, datos personales de terceros ni información confidencial.',
  category:'Práctica ejecutable',
  keywords:['privacidad','credenciales']
};
const recovery = {
  slug:'practica-recuperacion',
  question:'¿Qué hago si una ejecución falla?',
  answer:'Revisa el mensaje, reduce el ejemplo y compara lo esperado con lo obtenido. Si persiste, abre un ticket con pasos y el error, sin credenciales.',
  category:'Práctica ejecutable',
  keywords:['problema']
};
test('Only pinned and explicitly reviewed FAQ answers can reach Nara',()=>{
  assert.deepEqual(naraApprovedSlugList().sort(),['practica-recuperacion','practica-seguridad']);
  assert.deepEqual(filterNaraApprovedFaqs([safe,recovery]),[safe,recovery]);
});
test('No publication flag or old brand automatically approves unverified policy text',()=>{
  const stale = {slug:'que-incluye-free',question:'¿Qué incluye el plan Free?',answer:'Solo Nivel 1.',category:'Planes y facturación'};
  const personal={slug:'mentoria-isaac',question:'Mentorías',answer:'Persona privada',category:'Comunidad y mentoría'};
  assert.deepEqual(filterNaraApprovedFaqs([stale,personal]),[]);
  assert.equal(isNaraApprovedFaq(stale),false);
});
test('An edited article is blocked immediately until editorial reapproval',()=>{
  for(const key of ['question','answer','category']){
    assert.equal(isNaraApprovedFaq({...safe,[key]:safe[key]+' (cambio)'}),false,key);
  }
  assert.equal(isNaraApprovedFaq({...safe,slug:'unapproved'}),false);
});
test('Malformed input and inherited keys cannot bypass the editorial gate',()=>{
  assert.deepEqual(filterNaraApprovedFaqs(null),[]);
  assert.deepEqual(filterNaraApprovedFaqs([null,'x',{slug:'constructor'}]),[]);
  assert.equal(isNaraApprovedFaq({slug:'toString'}),false);
});
test('The content gate does not mutate backend records',()=>{
  const input=[Object.freeze({...safe}),Object.freeze({slug:'old',question:'unverified',answer:'old',category:'other'})];
  const original=input.map(x=>x.slug);
  assert.deepEqual(filterNaraApprovedFaqs(input).map(x=>x.slug),['practica-seguridad']);
  assert.deepEqual(input.map(x=>x.slug),original);
});
