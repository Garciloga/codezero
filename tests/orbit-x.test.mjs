import test from 'node:test';
import assert from 'node:assert/strict';
import {orbitNavigation,activeDestination,ORBIT_MODULES} from '../lib/orbit-navigation.ts';
import {analyticsSection,analyticsPeriod,chartPath,finitePercent} from '../lib/orbit-analytics.ts';

test('module reorganization preserves every authorized destination and excludes absent privileges',()=>{
 const input=[{title:'legacy',items:[['Inicio','/inicio','home'],['Competencias','/competencies','learning'],['Curso','/courses','learning'],['Equipo','/teams/o/progress','people'],['Prisma','/detroid','learning'],['Avisos','/notifications','help'],['Perfil','/profile','settings']]}];
 const groups=orbitNavigation(input,[['Analítica','/analytics','learning']]);
 assert.deepEqual(new Set(groups.flatMap(g=>g.items.map(i=>i[1]))),new Set([...input[0].items.map(i=>i[1]),'/analytics']));
 assert.ok(groups.every(g=>ORBIT_MODULES.includes(g.title)));
 assert.ok(!groups.flatMap(g=>g.items).some(i=>i[1].startsWith('/admin')));
 assert.equal(groups.find(g=>g.title==='SKILLS INTELLIGENCE').items[0][1],'/competencies');
});
test('permissions are not inferred from labels and restricted links stay absent',()=>{
 const groups=orbitNavigation([{title:'MI EMPRESA',items:[['Ajustes','/profile','settings']]}]);
 assert.deepEqual(groups.flatMap(g=>g.items.map(i=>i[1])),['/profile']);
});
test('query/hash destinations use the pathname and most specific route wins',()=>{
 const groups=orbitNavigation([{title:'old',items:[['Ruta','/dashboard?view=learning#my-learning-path','learning'],['Personas','/teams/abc/people','people'],['Ficha','/teams/abc/people/detail','people']]}]);
 assert.equal(activeDestination(groups,'/dashboard').item[0],'Ruta');
 assert.equal(activeDestination(groups,'/teams/abc/people/detail').item[0],'Ficha');
 assert.equal(activeDestination(groups,'/dashboard-other'),null);
});
test('duplicate URLs are deduplicated without deleting unique historical tools',()=>{
 const item=['Histórico','/technical-addon','learning'];assert.equal(orbitNavigation([{title:'x',items:[item,item]}]).flatMap(g=>g.items).length,1);
});
test('analytics sections and period input cannot select arbitrary implementations',()=>{
 for(const value of ['overview','heatmap','trends','competencies','participation','mobility','reports'])assert.equal(analyticsSection(value),value);
 assert.equal(analyticsSection('../admin'),null);assert.equal(analyticsPeriod(['90','30']),'all');assert.equal(analyticsPeriod('90'),'90');
});
test('unknown observations create gaps and never become zero-valued measurements',()=>{
 assert.equal(chartPath([null,2,null,4],4),'M 224.0 108.0 M 608.0 36.0');
 assert.equal(chartPath([null,NaN,Infinity,-1],4),'');
 assert.equal(chartPath([0,4],4),'M 32.0 180.0 L 608.0 36.0');
});
test('out of range and nonfinite percentages remain unavailable',()=>{
 for(const value of [null,undefined,NaN,Infinity,-1,101,'12'])assert.equal(finitePercent(value),null);
 assert.equal(finitePercent(0),0);assert.equal(finitePercent(100),100);
});
