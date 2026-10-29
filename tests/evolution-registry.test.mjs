import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {EVOLUTION_MODULES,evolutionFront,hasEvolutionActivation}=loadTs('lib/roadmap-foundations/evolution-registry.ts');

test('each of the five active fronts and reserved Prisma has a unique mapping',()=>{
 assert.deepEqual(EVOLUTION_MODULES.map(item=>item.id),['F1','F2','F3','F4','F5','F6']);
 assert.equal(new Set(EVOLUTION_MODULES.map(x=>x.feature)).size,6);
 assert.ok(EVOLUTION_MODULES.every(x=>x.existingCanonicals.length>0&&x.requireDeploymentApproval===true));
});
test('no front is enabled by importing the registry',()=>{
 assert.ok(EVOLUTION_MODULES.every(x=>!hasEvolutionActivation(x)));
 assert.equal(evolutionFront('F6').activation,'future');
 assert.equal(evolutionFront('F6').evolutionSources.length,0);
 assert.equal(evolutionFront('F4').activation,'disabled');
 assert.equal(evolutionFront('F3').activation,'disabled');
});
test('canonical sources are not duplicates of new module source files',()=>{
 for(const item of EVOLUTION_MODULES){
   assert.equal(new Set(item.existingCanonicals).size,item.existingCanonicals.length);
   assert.equal(new Set(item.evolutionSources).size,item.evolutionSources.length);
   assert.ok(item.existingCanonicals.every(path=>!item.evolutionSources.includes(path)));
   assert.ok([...item.existingCanonicals,...item.evolutionSources].every(path=>
     path.startsWith('lib/')||path.startsWith('app/')));
 }
});
test('no capability silently provisions Stripe or external job services',()=>{
 assert.ok(EVOLUTION_MODULES.every(m=>!m.evolutionSources.some(p=>/stripe|jobs-addon/i.test(p))));
 assert.equal(evolutionFront('F1').securityBoundary,'human_review');
 assert.equal(evolutionFront('F2').securityBoundary,'user_rls');
});
