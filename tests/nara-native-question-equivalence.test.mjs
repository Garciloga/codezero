import test from 'node:test';
import assert from 'node:assert/strict';
import {questionFingerprint,questionsEquivalent} from '../lib/nara/site-question-equivalence.mjs';
import {buildEditorialReport,renderEditorialReport} from '../lib/nara/site-editorial-report.mjs';

test('equivalent questions share content terms regardless of wording, case and accents',()=>{
  assert.equal(questionsEquivalent('¿Cuánto cuesta el plan Starter?','cuanto cuesta Starter plan'),true);
  assert.equal(questionsEquivalent('¿Cómo cancelo mi suscripción?','Como cancelo la suscripción'),true);
});
test('different topics or different numbers are not equivalent',()=>{
  assert.equal(questionsEquivalent('¿Cuánto cuesta el plan Starter?','¿Cuánto cuesta el plan Pro?'),false);
  assert.equal(questionsEquivalent('¿Cuánto cuesta una mentoría de 45 minutos?','¿Cuánto cuesta una mentoría de 90 minutos?'),false);
  assert.equal(questionsEquivalent('','¿Qué es Garciloga?'),false);
  assert.deepEqual(questionFingerprint('x'.repeat(300)),[]);
});
test('editorial report labels gaps from public pages only and never invents features',()=>{
  const pages=[
    {url:'https://garciloga.com',title:'Garciloga',text:'Garciloga reúne formación por puesto, Prisma y analítica para equipos y organizaciones. '.repeat(3)},
    {url:'https://garciloga.com/contact',title:'Contacto',text:'Escríbenos por correo para soporte de la plataforma.'}
  ];
  const report=buildEditorialReport(pages);
  assert.ok(report.missingTopics.some(t=>t.id==='pocket'));
  assert.match(report.missingTopics.find(t=>t.id==='pocket').action,/No se infiere desde el repositorio/);
  assert.equal(report.thinPages[0].url,'https://garciloga.com/contact');
  assert.equal(report.generatedFrom,'public_pages_only');
  assert.match(renderEditorialReport(report,'2026-11-13'),/Temas sin documentación pública/);
  assert.deepEqual(buildEditorialReport(null).missingTopics.length>0,true);
});
