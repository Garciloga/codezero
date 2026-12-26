import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestContactRole,priorityForReview} from '../lib/nara/sales/contact-role-suggestions.ts';

test('named general director is a potential decision contact, never authorized',()=>{
 const r=suggestContactRole({fullName:'Ejemplo',email:'direccion@empresa.mx',department:'Dirección General'});
 assert.deepEqual(r,{role:'leadership',evidence:'published_department',namedPerson:true,outreachAuthorized:false});
});
test('assistant director is not misrepresented as leadership',()=>{
 assert.notEqual(suggestContactRole({department:'Asistente de Dirección',email:'asistente@empresa.mx'}).role,'leadership');
});
test('RH alias is a hypothesis and not a confirmed current title',()=>{
 const r=suggestContactRole({email:'rh@empresa.mx'});
 assert.equal(r.role,'people_training');
 assert.equal(r.evidence,'email_alias');
 assert.equal(r.namedPerson,false);
});
test('operations department without name is medium priority only',()=>{
 const r=suggestContactRole({email:'info@empresa.mx',department:'Operaciones'});
 assert.equal(r.role,'operations');
 assert.equal(priorityForReview([r]),'medium');
});
test('recruitment address is not assumed to be a purchasing contact',()=>{
 const r=suggestContactRole({email:'vacantes@empresa.mx'});
 assert.equal(r.role,'recruitment');
 assert.equal(priorityForReview([r]),'low');
});
test('unclassified generic channels stay lower priority',()=>{
 const r=suggestContactRole({email:'hola@empresa.mx'});
 assert.equal(r.role,'unclassified');
 assert.equal(r.outreachAuthorized,false);
});
test('named operations director suggests manual high-priority review',()=>{
 const r=suggestContactRole({fullName:'Ejemplo',email:'operaciones@empresa.mx',department:'Subdirección de Operaciones'});
 assert.equal(r.role,'leadership');
 assert.equal(priorityForReview([r]),'high');
});
test('assistants and manager channels never imply contact permission',()=>{
 for(const department of ['Gerencia de Recursos Humanos','Gerencia de Tráfico','Gerencia de Finanzas']){
  assert.equal(suggestContactRole({department,email:'info@empresa.mx'}).outreachAuthorized,false);
 }
});
