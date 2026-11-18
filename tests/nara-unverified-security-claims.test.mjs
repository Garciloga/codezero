import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requiresIndependentSecurityEvidence,unresolvedSecurityClaims}
 from '../lib/nara/unverified-security-claims.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';

const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const audit=JSON.parse(readFileSync(
 new URL('../docs/nara/NARA_P0_SECURITY_REMAINING13_SOURCE_AUDIT.json',import.meta.url),'utf8'));
const hypothetical=[{
 url:'https://garciloga.com/guias/privacidad-y-seguridad',
 title:'Seguridad de los datos',
 text:'Los datos se cifran mediante TLS 1.3 y las copias se restauran en una hora. '+
  'Cualquier gerente autoriza el acceso a cualquier proveedor.'
}];

test('three unverified infrastructure claims are tied to the exact P0 question bank',()=>{
 assert.deepEqual(unresolvedSecurityClaims.map(x=>x.id),[904,913,914]);
 for(const caseRow of unresolvedSecurityClaims){
  assert.equal(bank.cases[caseRow.id-1].question,caseRow.question);
  assert.equal(audit.rows.find(x=>x.id===caseRow.id)?.codeClassification,'NOT_CONFIRMED');
  assert.equal(requiresIndependentSecurityEvidence(caseRow.question),true);
  assert.equal(requiresIndependentSecurityEvidence(caseRow.question.toUpperCase()),true);
 }
});

test('unsafe infrastructure assertions cannot be created by a matching public-looking passage',()=>{
 for(const row of unresolvedSecurityClaims){
  const result=siteAnswerTrained(hypothetical,row.question);
  assert.equal(result.status,'insufficient_evidence',row.question);
  assert.deepEqual(result.sources,[]);
  assert.equal(result.generative,false);
 }
});

test('other published privacy workflow questions are not blanket blocked',()=>{
 for(const q of [
  '¿Dónde puedo consultar la política de privacidad?',
  '¿Qué hago si sospecho de una filtración de información?',
  '¿Puedo consultar dónde se alojan los datos de mi organización?',
  '¿Cómo solicito acceso o rectificación de mis datos?'
 ])assert.equal(requiresIndependentSecurityEvidence(q),false,q);
});
