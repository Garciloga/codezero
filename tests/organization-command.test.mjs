import test from 'node:test';import assert from 'node:assert/strict';
import {commandHierarchy,organizationCommandData,commandSummary,commandScene} from '../lib/organization-command.ts';
import {homeInsights} from '../lib/home-insights.ts';
const member=(user_id,reports_to=null,role='learner')=>({user_id,reports_to,role,active:true,display_name:user_id,job_title:'Puesto QA'});
const now='2026-10-24T12:00:00Z';
function setup(){
 const people=[member('owner',null,'owner'),member('child','owner'),member('limited','private-parent')];
 const input={organizationId:'org-a',viewerId:'owner',mode:'company',now,members:people.map(p=>({user_id:p.user_id,display_name:p.display_name,learning_position_key:null})),assignments:[{user_id:'child',activity_key:'one',title:'Actividad',competency:'data',created_at:now,due_at:null}],results:[],history:[],profiles:[],plans:[],teams:[{id:'team-a',name:'Equipo A'}],teamMembers:[{team_id:'team-a',user_id:'child'}],errors:[]};
 return {org:'org-a',name:'Empresa A',viewer:'owner',role:'owner',directory:people.map(p=>({...p})),people,insights:homeInsights(input),grants:[],teamMembers:input.teamMembers,period:'all'};
}
test('hierarchy retains registered edges, redacts out-of-scope parents and handles a deep chain without recursion',()=>{
 const graph=commandHierarchy([member('c','b'),member('b','a'),member('a'),member('outside','secret-id')]);assert.deepEqual(graph.find(n=>n.id==='c'),{id:'c',parentId:'b',outsideParent:false,depth:2,cycle:false});
 assert.deepEqual(graph.find(n=>n.id==='outside'),{id:'outside',parentId:null,outsideParent:true,depth:0,cycle:false});assert.ok(!JSON.stringify(graph).includes('secret-id'));
 const deep=Array.from({length:12000},(_,i)=>({user_id:String(i),reports_to:i?String(i-1):null})).reverse();const result=commandHierarchy(deep);assert.equal(result[0].depth,11999);
});
test('cycles and their descendants are marked for review, never repaired or silently dropped',()=>{
 const graph=commandHierarchy([member('a','b'),member('b','a'),member('c','a'),member('self','self'),member('root')]);assert.equal(graph.length,5);for(const id of ['a','b','c','self']){const n=graph.find(n=>n.id===id);assert.equal(n.depth,null);assert.equal(n.cycle,true);}assert.equal(graph.find(n=>n.id==='a').parentId,'b');assert.equal(graph.find(n=>n.id==='root').depth,0);
});
test('projection intersects authorized directory and RLS rows and excludes private fields and missing parents',()=>{
 const x=setup();x.directory.push({...member('outsider'),email:'private@example.invalid'});x.directory[2].reports_to='secret-person-id';x.people[1].private_feedback='Secret feedback';
 const out=organizationCommandData(x);assert.deepEqual(out.people.map(p=>p.id),['owner','child','limited']);const raw=JSON.stringify(out);for(const value of ['outsider','private@example.invalid','secret-person-id','private_feedback','Secret feedback'])assert.ok(!raw.includes(value));
 assert.deepEqual(out.people.find(p=>p.id==='limited').parentId,null);assert.equal(out.people.find(p=>p.id==='limited').outsideParent,true);assert.deepEqual(out.teams,[{id:'team-a',name:'Equipo A'}]);
 assert.throws(()=>organizationCommandData({...x,insights:{...x.insights,organizationId:'other'}}),/SCOPE_MISMATCH/);
});
test('additional person links require existing owner, self, direct-report or explicit team permission',()=>{
 const x=setup();x.viewer='supervisor';x.role='supervisor';x.directory.push(member('supervisor',null,'supervisor'));x.people.push(member('supervisor',null,'supervisor'));
 assert.equal(organizationCommandData(x).people.find(p=>p.id==='child').href,null);
 x.grants=[{team_id:'team-a'}];assert.ok(organizationCommandData(x).people.find(p=>p.id==='child').href.includes('/person/child'));
 x.grantError=true;assert.equal(organizationCommandData(x).people.find(p=>p.id==='child').href,null);
});
test('unknown sources remain unknown; actual zero and unassigned people retain their meaning',()=>{
 const x=setup(),normal=organizationCommandData(x),summary=commandSummary(normal.people);assert.equal(summary.total,1);assert.equal(summary.completed,0);assert.equal(summary.percent,0);assert.equal(summary.assigned,1);assert.equal(summary.measured,1);
 const unavailable=organizationCommandData({...x,insights:{...x.insights,errors:['results','history']}});const failed=commandSummary(unavailable.people);assert.equal(failed.completed,null);assert.equal(failed.total,null);assert.equal(failed.percent,null);assert.equal(failed.gaps,null);
 assert.equal(commandSummary([]).percent,null);
});
test('team membership is explicit, scoped, deduplicated and never inferred from names',()=>{
 const x=setup();x.teamMembers=[{team_id:'team-a',user_id:'child'},{team_id:'team-a',user_id:'child'},{team_id:'secret-team',user_id:'child'},{team_id:'team-a',user_id:'foreign'}];
 const out=organizationCommandData(x);assert.deepEqual(out.people.find(p=>p.id==='child').teamIds,['team-a']);assert.ok(!JSON.stringify(out).includes('secret-team'));assert.ok(!JSON.stringify(out).includes('foreign'));
});
test('scenes connect only actual parents visible on this page, with no cyclic or artificial edges',()=>{
 const out=organizationCommandData(setup());const scene=commandScene(out.people,true);assert.deepEqual(scene.edges.map(e=>e.id),['owner:child']);assert.ok(scene.edges[0].length>0);assert.equal(scene.positions.find(p=>p.id==='child').z,24);
 assert.equal(commandScene(out.people.filter(p=>p.id==='child'),true).edges.length,0);assert.ok(commandScene(out.people,false).positions.every(p=>p.z===0));
});
test('HomeInsights exposes team memberships only within the authorized, filtered scope',()=>{
 const x=setup();assert.deepEqual(x.insights.teamMemberships,[{team_id:'team-a',user_id:'child'}]);
});

import {loadTs} from './helpers/load-typescript.mjs';
test('server loader fails closed without a directory and batches only authorized members using viewer-scoped grants',async()=>{
 const x=setup(),calls=[];const query={select(v){calls.push(['select',v]);return this;},eq(k,v){calls.push([k,v]);return this;},order(){return this;},range(){return Promise.resolve({data:[],error:null});}};
 const {loadOrganizationCommand}=loadTs('lib/organization-command-server.ts',{
  './home-insights-server':{loadHomeInsights:async(...args)=>{calls.push(['insights',...args]);return {...x.insights,teamMemberships:x.teamMembers};}},
  './workspace-pages':{readWorkspacePages:async fn=>fn(0,999)},
 });
 const data={directory:null,people:x.people,user:{id:x.viewer},own:{role:x.role},organization:{id:x.org,name:x.name},supabase:{from(table){calls.push(['table',table]);return query;}}};
 assert.equal(await loadOrganizationCommand(data,'30'),null);assert.deepEqual(calls,[]);
 data.directory=x.directory.filter(p=>p.user_id!=='limited');const result=await loadOrganizationCommand(data,'30');assert.equal(result.people.length,2);const insight=calls.find(c=>c[0]==='insights');assert.deepEqual(insight.slice(1),[x.org,'company',x.people.slice(0,2).map(p=>({user_id:p.user_id,display_name:p.display_name,learning_position_key:null})),{period:'30'}]);assert.ok(calls.some(c=>c[0]==='organization_id'&&c[1]===x.org));assert.ok(calls.some(c=>c[0]==='user_id'&&c[1]===x.viewer));assert.ok(calls.some(c=>c[0]==='can_view'&&c[1]===true));
});
