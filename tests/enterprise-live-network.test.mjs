import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildEnterpriseLiveGraph} from '../lib/enterprise-live-network.ts';
const text=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const record=(id,opts={})=>({
 id,name:'Empleado '+id,role:'learner',position:'Customer Success',parentId:null,outsideParent:false,
 depth:0,cycle:false,teamIds:['team-one'],href:'/teams/00000000-0000-4000-8000-000000000001/person/'+id,
 completed:2,total:3,percent:67,skills:[],...opts
});
const teams=[{id:'team-one',name:'Soporte'},{id:'team-two',name:'Comercial'}];
test('graph contains only real server-authorized people and visible teams',()=>{
 const roster=[
  record('leader',{role:'manager',parentId:null,teamIds:['team-one','team-two']}),
  record('worker',{parentId:'leader',skills:[{key:'comms',name:'Comunicación',level:3,count:4,expected:4}]}),
  record('private',{href:null,skills:[{key:'private',name:'Confidencial',level:4,count:10,expected:4}]}),
  record('bad',{href:'https://external.invalid/person/bad'}),
  record('cyclic',{cycle:true,href:'/teams/uuid/person/cyclic'}),
 ];
 const g=buildEnterpriseLiveGraph('Empresa real',roster,teams);
 assert.equal(g.peopleShown,2);
 assert.ok(g.nodes.some(n=>n.id==='person:worker'));
 assert.ok(!g.nodes.some(n=>n.id==='person:private'||n.id==='person:bad'||n.id==='person:cyclic'));
 assert.ok(!g.nodes.some(n=>n.label==='Confidencial'));
 assert.ok(g.edges.some(e=>e.source==='person:leader'&&e.target==='person:worker'&&e.kind==='structure'));
 assert.ok(g.edges.some(e=>e.source==='person:worker'&&e.target==='skill:comms'&&e.kind==='evidence'));
 assert.equal(g.teamsShown,2);
 for(const e of g.edges){assert.ok(g.nodes.some(n=>n.id===e.source));assert.ok(g.nodes.some(n=>n.id===e.target));}
});
test('unreviewed and unsupported skills never look like measured evidence',()=>{
 const g=buildEnterpriseLiveGraph('Empresa',[
 record('p',{skills:[
 {key:'low',name:'Sin evidencia',count:2,level:4,expected:4},
 {key:'invalid',name:'Nivel falso',count:9,level:5,expected:4},
 {key:'good',name:'Verificada',count:3,level:2,expected:3}
 ]})
 ],teams);
 assert.equal(g.skillsShown,1);
 assert.equal(g.nodes.find(n=>n.kind==='skill')?.label,'Verificada');
 assert.ok(!g.nodes.some(n=>n.label==='Sin evidencia'||n.label==='Nivel falso'));
});
test('absence of authorized records produces no synthetic employees or competencies',()=>{
 const g=buildEnterpriseLiveGraph('Empresa vacía',[],teams);
 assert.deepEqual(g.nodes.map(n=>n.kind),['organization']);
 assert.equal(g.edges.length,0);
 assert.equal(g.peopleShown,0);
 assert.equal(g.skillsShown,0);
});
test('graph caps individual data display and reports omitted authorized records',()=>{
 const p=Array.from({length:48},(_,i)=>record(String(i).padStart(3,'0'),{teamIds:[]}));
 const g=buildEnterpriseLiveGraph('Empresa',p,[]);
 assert.equal(g.peopleShown,36);
 assert.equal(g.peopleOmitted,12);
 assert.ok(g.edges.every(e=>e.kind==='structure'));
});
test('real Suite 360 uses the graph with server-scoped href-only people',()=>{
 const s=text('app/components/enterprise/enterprise-suite-360.tsx');
 assert.match(s,/import\('\.\/enterprise-live-network'\)/);
 assert.match(s,/people=\{openable\}/);
 assert.match(s,/organizationId=\{data\.organizationId\}/);
 assert.match(s,/capabilities\.shared/);
 const graph=text('app/components/enterprise/enterprise-live-network.tsx');
 assert.doesNotMatch(graph,/fetch\(|createAdminSupabase|\.insert\(|\.update\(/);
 assert.match(graph,/person\.href/);
 assert.match(graph,/atlas\?/);
});
