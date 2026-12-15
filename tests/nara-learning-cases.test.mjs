import test from 'node:test';
import assert from 'node:assert/strict';
import {screenNaraCaseLearningText,proposeNaraResolvedCaseLesson,createNaraCaseLessonReview,summarizeNaraLearningCandidates} from '../lib/nara-learning-cases.mjs';
const sample={
  sourceKind:'manually-sanitized-case',confirmedResolved:true,
  humanRedactionConfirmed:true,allowedForInternalLearning:true,
  category:'tecnico',module:'android',
  symptom:'La pantalla de inicio de la aplicación no termina de cargar.',
  steps:['Cerrar y volver a iniciar la aplicación sin compartir datos personales.'],
  resolution:'Después de reiniciar la aplicación, el equipo comprobó que la pantalla cargó correctamente.'
};
test('Verified sanitized case yields only an unpublished proposal',()=>{
 const lesson=proposeNaraResolvedCaseLesson(sample);
 assert.equal(lesson?.status,'pending_independent_editorial_review');
 assert.equal(lesson.mayAnswerCustomers,false);
 assert.equal(lesson.mayCreateOrCloseTicket,false);
 assert.match(lesson.digest,/^[a-f0-9]{64}$/);
 for(const key of ['userId','ticketId','tenantId','email','organizationId'])assert.equal(Object.hasOwn(lesson,key),false);
});
test('Never infer permission or resolution from unknown source',()=>{
 for(const patch of [{confirmedResolved:false},{allowedForInternalLearning:false},{humanRedactionConfirmed:false},
  {sourceKind:'raw-support-ticket'},{module:'__proto__'},{category:'unknown'},
  {steps:[]},{resolution:'Listo'}])
  assert.equal(proposeNaraResolvedCaseLesson({...sample,...patch}),null);
});
test('Reject exposed emails, URLs, UUIDs, phone and credential-shaped data',()=>{
 for(const text of [
   'Cliente someone@example.org reportó un fallo.',
   'Revisar el enlace https://example.invalid/registro.',
   'Se relaciona con 00000000-0000-4000-8000-000000000001.',
   'Llamar al +52 55 1234 5678 para resolverlo.',
   ['La clave: ','valor-ficticio-prueba'].join('')
 ]){
  assert.ok(screenNaraCaseLearningText([text]).length>0);
  assert.equal(proposeNaraResolvedCaseLesson({...sample,resolution:text}),null);
 }
});
test('A review record cannot publish nor claim authenticated approval',()=>{
 const candidate=proposeNaraResolvedCaseLesson(sample);
 const review={decision:'approve',reviewerId:'qa-review',expectedDigest:candidate.digest,reviewedOn:'2026-10-30'};
 assert.equal(createNaraCaseLessonReview(candidate,{...review,expectedDigest:'0'.repeat(64)}),null);
 const record=createNaraCaseLessonReview(candidate,review);
 assert.equal(record.publication,'requires-code-and-release-approval');
 assert.equal(Object.hasOwn(record,'resolution'),false);
});
test('Aggregate metrics contain no identifiable or raw ticket text',()=>{
 const caseItem=proposeNaraResolvedCaseLesson(sample);
 const result=summarizeNaraLearningCandidates([caseItem,caseItem,null]);
 assert.equal(result.pending,2);
 assert.equal(result.invalid,1);
 assert.equal(result.byModule.android,2);
 assert.equal(JSON.stringify(result).includes(sample.symptom),false);
});
