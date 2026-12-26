import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadTs} from './helpers/load-typescript.mjs';
const {trainingCoverage}=loadTs('lib/enterprise-readiness.ts');
const {prioritySkillKeys}=loadTs('lib/role-skills.ts');
test('sin puesto ni prioridades: no inventa cobertura ni 100%',()=>{
 const a=trainingCoverage(null,['skill-qbr']);
 assert.equal(a.status,'no_profile');assert.equal(a.coveragePercent,null);
 assert.equal(a.requiresHumanReview,false);
 assert.equal(trainingCoverage('puesto-inexistente',[]).status,'no_profile');
});
test('solo prioridades dominadas; no cuenta duplicados ni habilidades ajenas',()=>{
 const keys=prioritySkillKeys('customer_success');assert.ok(keys.length>=2);
 const a=trainingCoverage('customer_success',[keys[0],keys[0],'unknown-skill']);
 assert.equal(a.covered,1);assert.equal(a.total,keys.length);
 assert.equal(a.completedSkills.length,1);assert.equal(a.missingSkills.length,keys.length-1);
 assert.equal(a.status,'learning_gaps');
});
test('100% de práctica requiere revisión humana, nunca promueve al empleado',()=>{
 const keys=prioritySkillKeys('customer_success');
 const a=trainingCoverage('customer_success',keys);
 assert.equal(a.status,'human_review_pending');assert.equal(a.coveragePercent,100);
 assert.equal(a.requiresHumanReview,true);assert.deepEqual(a.missingSkills,[]);
});
test('sin práctica informa ausencia de cobertura prioritaria',()=>{
 const a=trainingCoverage('customer_success',[]);
 assert.equal(a.status,'no_practice');assert.equal(a.covered,0);
});
test('seguridad: RPC restringido por actor, perfiles solo de IDs visibles',()=>{
 const src=fs.readFileSync('app/teams/[organizationId]/readiness/page.tsx','utf8');
 assert.match(src,/organization_activity_progress/);
 assert.match(src,/p_actor:session\.user\.id/);
 assert.match(src,/\.eq\('organization_id',org\)/);
 assert.match(src,/\.in\('user_id',ids\)/);
 assert.match(src,/if\(error\)notFound\(\)/);
 assert.doesNotMatch(src,/\.from\('profiles'\)/);
});
