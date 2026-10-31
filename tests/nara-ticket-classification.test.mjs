import test from 'node:test';
import assert from 'node:assert/strict';
import {getNaraTicketFormClassification} from '../lib/nara-ticket-classification.mjs';
const modules=[{id:'account',label:'Cuenta'},{id:'android',label:'Android'}];
test('No draft requires the customer to select both category and module',()=>{
 assert.deepEqual(getNaraTicketFormClassification(null,modules),{category:'',module:''});
 assert.deepEqual(getNaraTicketFormClassification(undefined,modules),{category:'',module:''});
});
test('An unclassified draft never silently becomes a technical support request',()=>{
 const chosen=getNaraTicketFormClassification({category:null,affectedModule:null},modules);
 assert.deepEqual(chosen,{category:'',module:''});
 assert.notEqual(chosen.category,'tecnico');
});
test('The category and module of a verified draft remain suggestions editable by the customer',()=>{
 const result=getNaraTicketFormClassification({category:'cuenta',affectedModule:'account'},modules);
 assert.deepEqual(result,{category:'cuenta',module:'account'});
 assert.equal(Object.isFrozen(result),true);
});
test('Unknown or unavailable category and module hints fail safely to blank selections',()=>{
 for(const hint of [
  {category:'admin',affectedModule:'secret-admin'},
  {category:'__proto__',affectedModule:'constructor'},
  {category:'tecnico',affectedModule:'removed-service'}
 ]){
  const result=getNaraTicketFormClassification(hint,modules);
  assert.equal(result.module,'');
  assert.notEqual(result.category,'admin');
 }
 assert.deepEqual(getNaraTicketFormClassification({category:'tecnico',affectedModule:'android'},[]),{category:'tecnico',module:''});
});
test('One known hint cannot override an unrelated field still needing user review',()=>{
 assert.deepEqual(getNaraTicketFormClassification({category:'facturacion',affectedModule:null},modules),{category:'facturacion',module:''});
 assert.deepEqual(getNaraTicketFormClassification({category:null,affectedModule:'account'},modules),{category:'',module:'account'});
});
test('Never reflect attacker-supplied module identifiers into the form',()=>{
 const malicious=[{id:'__proto__',label:'Spoof'},Object.create({id:'account'})];
 assert.deepEqual(getNaraTicketFormClassification({category:'otro',affectedModule:'constructor'},modules),{category:'otro',module:''});
 assert.deepEqual(getNaraTicketFormClassification({category:'otro',affectedModule:'account'},malicious),{category:'otro',module:''});
});
