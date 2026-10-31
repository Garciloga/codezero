import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {enterpriseIntelligence} from '../lib/enterprise-intelligence.ts';

const member=(id,skills=[],href='/teams/org/person/'+id)=>({
 id,name:id,role:'learner',position:'Customer Success',href,parentId:null,
 outsideParent:false,depth:0,cycle:false,teamIds:[],targetTitle:null,learningRoute:null,
 completed:null,total:null,percent:null,skills
});
const skill=(key,level,count,expected=null)=>({key,name:key,level,count,expected});
const data=(people,overrides={})=>({viewerRole:'admin',people,errors:[],...overrides});

test('only sufficiently evidenced strengths, explicit role gaps, and missing data are returned',()=>{
 const report=enterpriseIntelligence(data([
  member('Ana',[skill('comunicacion',3,4,3),skill('datos',2,3,3)]),
  member('Beto',[skill('tecnico',4,2,4),skill('negociacion',0,3,4)]),
  member('Carla',[skill('planificacion',4,3,null)]),
 ]));
 assert.equal(report.status,'ready');
 assert.equal(report.people,3);
 assert.equal(report.assessed,2);
 assert.equal(report.needEvidence,1);
 assert.deepEqual(report.strengths.map(s=>s.personName),['Ana','Carla']);
 assert.deepEqual(report.development.map(s=>s.personName),['Ana']);
 assert.equal(report.development[0].expected,3);
 assert.equal(report.withoutEvidence[0].name,'Beto');
});

test('no career readiness claims, employee rank or invented gaps without expected profile',()=>{
 const report=enterpriseIntelligence(data([
  member('Zoe',[skill('planning',2,5,null)]),
  member('Adan',[skill('planning',4,5,null)]),
 ]));
 assert.equal(report.development.length,0);
 assert.deepEqual(report.strengths.map(s=>s.personName),['Adan']);
 assert.equal(report.assessed,2);
});

test('missing history and profiles fail closed; learner cannot see intelligence',()=>{
 const p=[member('Private',[skill('data',4,5,3)])];
 for (const reason of ['history','profiles','members']){
  const report=enterpriseIntelligence(data(p,{errors:[reason]}));
  assert.equal(report.status,'unavailable');
  assert.deepEqual(report.strengths,[]);
 }
 const blocked=enterpriseIntelligence(data(p,{viewerRole:'learner'}));
 assert.equal(blocked.status,'forbidden');
 assert.deepEqual(blocked.strengths,[]);
 assert.equal(blocked.people,0);
});

test('UI remains within the existing authorized organization projection',()=>{
 const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const view=read('app/components/enterprise/organization-command-explorer.tsx');
 const ui=read('app/components/enterprise/enterprise-intelligence.tsx');
 const source=read('lib/enterprise-intelligence.ts');
 const home=read('app/inicio/company-home.tsx');
 assert.match(view,/EnterpriseIntelligence data=\{data\}/);
 assert.match(view,/viewerRole/);
 assert.match(ui,/enterpriseIntelligence\(data\)/);
 assert.match(ui,/No hay brechas verificables/);
 assert.match(ui,/revisión humana/);
 assert.doesNotMatch(source,/createAdminSupabase|service_role|from\(/);
 assert.match(home,/Inteligencia empresarial/);
});
