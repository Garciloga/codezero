import test from 'node:test';
import assert from 'node:assert/strict';
import {draftScenarioPhases,draftBranchTrace,draftBranchPressure,DRAFT_BRANCH_COURSES} from '../lib/draft-branch-scenarios.ts';
const stages=(c,topic='Evaluación comercial')=>draftScenarioPhases(c,topic,'Análisis de hechos','Distinguir hechos y consecuencias','La evidencia inicial no coincide','La capacidad se reduce un 30 %');
test('all nineteen scenarios produce unique domain-specific choices in three phases',()=>{
 assert.equal(DRAFT_BRANCH_COURSES.length,19);
 for(const c of DRAFT_BRANCH_COURSES){
  const p=stages(c);
  assert.deepEqual(p.map(z=>z.phase),['diagnóstico','ejecución','revisión']);
  assert.equal(new Set(p.flatMap(z=>z.alternatives.map(o=>o.action))).size,9,c);
  for(const a of p.flatMap(z=>z.alternatives)){assert.equal(a.evidenceRequired.includes('indicador'),true);assert.equal(a.scenarioVersion,'2026-10-11-v1');}
 }
 assert.notEqual(stages('grc-advanced')[0].alternatives[0].action,stages('professional-languages')[0].alternatives[0].action);
});
test('different topics and competencies yield different choices',()=>{
 const a=stages('metrics-lab','GRR y NRR'),b=stages('metrics-lab','Causalidad y correlación');
 assert.notEqual(a[0].alternatives[0].action,b[0].alternatives[0].action);
 assert.notEqual(draftScenarioPhases('metrics-lab','GRR y NRR','Comunicación','Defender supuestos','conflicto','restricción')[0].alternatives[0].action,a[0].alternatives[0].action);
});
test('reviewed selections branch the next prompt and have different cumulative effects',()=>{
 const p=stages('manager-toolkit');
 assert.notEqual(draftBranchPressure(p,1,'a'),draftBranchPressure(p,1,'b'));
 const a=draftBranchTrace(p,['a','b','c']),b=draftBranchTrace(p,['c','a','b']);
 assert.notDeepEqual(a.indices,b.indices);
 assert.equal(a.events.length,3);
 assert.match(a.disclaimer,/ficticios/);
});
test('missing or invalid choices cannot create imaginary approved progress',()=>{
 const p=stages('retention');
 assert.equal(draftBranchTrace(p,[]).events.length,0);
 assert.equal(draftBranchTrace(p,['a',null,'c']).events.length,1);
 assert.throws(()=>stages('not-a-course'),/UNKNOWN_DRAFT_SCENARIO/);
});
