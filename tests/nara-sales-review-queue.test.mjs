import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestResearchContact,focusForReview,salesAngleForReview} from '../lib/nara/sales/review-queue.ts';
import {suggestContactRole} from '../lib/nara/sales/contact-role-suggestions.ts';

const contact=(id,opts={})=>({
 id,full_name:opts.name??null,email:opts.email??'general@ejemplo.mx',phone:null,
 department:opts.department??null,sourceUrl:opts.sourceUrl??null,
 suggestion:suggestContactRole({fullName:opts.name??null,email:opts.email??'general@ejemplo.mx',department:opts.department??null})
});

test('prefer identified leadership over anonymous generic mailboxes',()=>{
 const selected=suggestResearchContact([
  contact('generic',{email:'ventas@ejemplo.mx'}),
  contact('executive',{name:'Contacto X',email:'direccion@ejemplo.mx',department:'Dirección General',sourceUrl:'https://empresa.mx/contacto'}),
  contact('ops',{email:'operaciones@ejemplo.mx',department:'Operaciones'})
 ]);
 assert.equal(selected?.id,'executive');
 assert.equal(selected?.suggestion.outreachAuthorized,false);
});
test('named operations role with source beats unidentified RH alias',()=>{
 const selected=suggestResearchContact([
  contact('rh',{email:'rh@ejemplo.mx'}),
  contact('ops',{name:'Contacto Y',email:'operaciones@ejemplo.mx',department:'Gerencia de Operaciones',sourceUrl:'https://empresa.mx'})
 ]);
 assert.equal(selected?.id,'ops');
 assert.equal(focusForReview(selected),'operations');
});
test('no priority prospect if only recruitment or general mail',()=>{
 const selected=suggestResearchContact([
  contact('vacantes',{email:'vacantes@ejemplo.mx'}),
  contact('info',{email:'info@ejemplo.mx'})
 ]);
 assert.equal(selected,null);
 assert.equal(focusForReview(selected),'missing');
});
test('never claim buyer intent or sending authorization',()=>{
 const selected=suggestResearchContact([contact('rh',{email:'rh@ejemplo.mx'})]);
 assert.equal(selected?.suggestion.namedPerson,false);
 assert.equal(selected?.suggestion.outreachAuthorized,false);
 assert.match(salesAngleForReview('people_training'),/Prisma/);
});
test('stable choice for equally scored contacts',()=>{
 const a=contact('one',{email:'operaciones-b@ejemplo.mx',department:'Operaciones'});
 const b=contact('two',{email:'operaciones-a@ejemplo.mx',department:'Operaciones'});
 assert.equal(suggestResearchContact([a,b])?.id,'two');
 assert.equal(suggestResearchContact([b,a])?.id,'two');
});
test('role focus and angle reflect only published or inferred area',()=>{
 const x=contact('ops',{email:'operaciones@ejemplo.mx',department:'Operaciones'});
 assert.equal(focusForReview(suggestResearchContact([x])),'operations');
 assert.match(salesAngleForReview('operations'),/Clock-in/);
 assert.match(salesAngleForReview('leadership'),/Suite modular/);
});
test('empty list cannot imply a decision maker',()=>{
 assert.equal(suggestResearchContact([]),null);
 assert.equal(focusForReview(null),'missing');
});
