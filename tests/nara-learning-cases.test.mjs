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
 assert.equal(result.pending,1);
 assert.equal(result.invalid,1);
 assert.equal(result.duplicates,1);
 assert.equal(result.byModule.android,1);
 assert.equal(JSON.stringify(result).includes(sample.symptom),false);
});

test('Editorial review cannot accept a tampered lesson, copied digest or sensitive text',()=>{
 const candidate=proposeNaraResolvedCaseLesson(sample);
 const decision={decision:'approve',reviewerId:'qa-review',expectedDigest:candidate.digest,reviewedOn:'2026-10-30'};
 const modifications=[
  {...candidate,resolution:'La solución cambió: revisar la cuenta desde otro equipo y reiniciar la aplicación.'},
  {...candidate,symptom:'Falló otra parte distinta de la aplicación en una pantalla de bienvenida.'},
  {...candidate,module:'account'},
  {...candidate,category:'cuenta'},
  {...candidate,steps:['Solicitar el correo alguien@example.org para investigar el incidente.']},
  {...candidate,mayAnswerCustomers:true},
  {...candidate,inputProvenance:'raw-support-ticket'},
  {...candidate,digest:'f'.repeat(64)}
 ];
 for(const modified of modifications){
  assert.equal(createNaraCaseLessonReview(modified,decision),null);
  assert.deepEqual(summarizeNaraLearningCandidates([modified]),{
   pending:0,invalid:1,duplicates:0,byModule:Object.create(null)
  });
 }
 assert.equal(createNaraCaseLessonReview(candidate,decision)?.decision,'approve');
 assert.equal(summarizeNaraLearningCandidates([candidate]).pending,1);
});

test('Repeated resolved cases do not artificially inflate editorial pending counts',()=>{
 const first=proposeNaraResolvedCaseLesson(sample);
 const second=proposeNaraResolvedCaseLesson({...sample,resolution:
  'Un reinicio de la aplicación permitió completar el flujo de inicio después de revisar los pasos.'});
 const aggregate=summarizeNaraLearningCandidates([
  first,first,{...first,steps:[...first.steps]},second,second,null
 ]);
 assert.equal(aggregate.pending,2);
 assert.equal(aggregate.duplicates,3);
 assert.equal(aggregate.invalid,1);
 assert.equal(aggregate.byModule.android,2);
 assert.equal(Object.hasOwn(aggregate.byModule,'__proto__'),false);
 assert.equal(JSON.stringify(aggregate).includes(first.digest),false);
 assert.equal(JSON.stringify(aggregate).includes(first.symptom),false);
 assert.equal(Object.isFrozen(aggregate),true);
 assert.equal(Object.isFrozen(aggregate.byModule),true);
});
test('Every invalid duplicate counts only as invalid, never as pending',()=>{
 const valid=proposeNaraResolvedCaseLesson(sample);
 const tampered={...valid,symptom:'El problema se convirtió en otro ejemplo que no fue revisado'};
 const result=summarizeNaraLearningCandidates([valid,tampered,tampered,valid]);
 assert.deepEqual({...result.byModule},{android:1});
 assert.equal(result.pending,1);
 assert.equal(result.duplicates,1);
 assert.equal(result.invalid,2);
});
