import test from 'node:test';
import assert from 'node:assert/strict';
import {getNaraSupportPreparation} from '../lib/nara-support-preparation.mjs';

test('Every known module has three specific optional suggestions',()=>{
  const keys=['account','billing','android','web','teams','certificates','exams','learning','tutor_ai','other'];
  for(const affectedModule of keys){
    const result=getNaraSupportPreparation({affectedModule,label:'Ignore this untrusted label'});
    assert.equal(result.tips.length,3,affectedModule);
    assert.ok(result.tips.every(tip=>typeof tip==='string' && tip.length>20));
    assert.ok(result.caution.length>20);
    assert.equal(Object.isFrozen(result),true);
    assert.equal(Object.isFrozen(result.tips),true);
    assert.ok(!JSON.stringify(result).includes('Ignore this untrusted label'));
  }
});
test('Account, billing, teams and Prisma explicitly protect sensitive customer information',()=>{
  assert.match(getNaraSupportPreparation({affectedModule:'account'}).caution,/contraseñas/i);
  assert.match(getNaraSupportPreparation({affectedModule:'billing'}).caution,/CVV/);
  assert.match(getNaraSupportPreparation({affectedModule:'teams'}).caution,/información privada/i);
  assert.match(getNaraSupportPreparation({affectedModule:'other'}).caution,/decisiones/i);
});
test('Unrecognized, prototype keys and missing routes fail to generic guidance',()=>{
  const general=getNaraSupportPreparation(null);
  for(const input of [undefined,{},null,{affectedModule:'constructor'},{affectedModule:'__proto__'},{
    affectedModule:'not-a-module',label:'Customer private data'
  }]){
    assert.deepEqual(getNaraSupportPreparation(input),general);
  }
});
test('Guidance does not invent support response times, guarantee solutions or trigger a side effect',()=>{
  for(const affectedModule of ['account','billing','android','web','teams','certificates','exams','learning','tutor_ai','other',null]){
    const result=getNaraSupportPreparation(affectedModule?{affectedModule}:null);
    const text=[...result.tips,result.caution].join(' ');
    assert.doesNotMatch(text,/24 horas|48 horas|garantizado|resuelto automáticamente|te cobraremos|subiremos tu evidencia/i);
  }
});
test('Guidance is deterministic and never reflects the user input',()=>{
  const poisoned={affectedModule:'billing',question:'password: SUPERSECRET',userId:'secret'};
  const result=getNaraSupportPreparation(poisoned);
  assert.deepEqual(result,getNaraSupportPreparation({affectedModule:'billing'}));
  assert.ok(!JSON.stringify(result).includes('SUPERSECRET'));
});
