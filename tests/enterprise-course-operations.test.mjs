import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectEnterpriseCoursePanel} from '../lib/enterprise-course-operations.ts';
const U='00000000-0000-4000-8000-000000000001',V='00000000-0000-4000-8000-000000000002',T='00000000-0000-4000-8000-000000000003';
const command={organizationId:U,people:[
 {id:V,href:'/teams/'+U+'/person/'+V,cycle:false},
 {id:T,href:null,cycle:false},
],teams:[{id:'team-visible',name:'Equipo visible'}]};
const row=(user_id,id)=>({id,user_id,name:'Member '+id,course_title:'Curso verificado',due_at:'2026-12-01',read:2,total:10,status:'in_progress'});
test('course operations project only openable, manageable same-tenant people and their assignments',()=>{
 const panel=projectEnterpriseCoursePanel(command,{people:[{user_id:V,name:'Visible'},{user_id:T,name:'Restricted'}],
 teams:[{id:'team-visible',name:'Visible'},{id:'team-hidden',name:'Oculto'}],
 courses:[{id:'course-1',title:'Curso real'}],assignments:[row(V,'a1'),row(T,'a2')]},'2026-11-04');
 assert.deepEqual(panel.people,[{id:V,name:'Visible'}]);
 assert.deepEqual(panel.teams,[{id:'team-visible',name:'Visible'}]);
 assert.equal(panel.assignments.length,1);
 assert.equal(panel.assignments[0].memberId,V);
 assert.deepEqual(panel.courses,[{id:'course-1',title:'Curso real'}]);
 assert.equal(panel.today,'2026-11-04');
});
test('forged wrong-organization href and cyclic members are excluded',()=>{
 const c={...command,people:[{id:V,href:'/teams/'+T+'/person/'+V,cycle:false},{id:T,href:'/teams/'+U+'/person/'+T,cycle:true}]};
 const panel=projectEnterpriseCoursePanel(c,{people:[{user_id:V,name:'One'},{user_id:T,name:'Two'}],courses:[],teams:[],assignments:[row(V,'a'),row(T,'b')]},'2026-11-04');
 assert.equal(panel.people.length,0);assert.equal(panel.assignments.length,0);
});
test('Suite 360 course forms post to the existing audited, organization-scoped assignment RPC',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const component=read('app/components/enterprise/enterprise-course-operations.tsx');
 const page=read('app/teams/[organizationId]/suite-360/page.tsx');
 const api=read('app/api/teams/course-assignments/route.ts');
 const shell=read('app/components/enterprise/enterprise-suite-360.tsx');
 assert.match(component,/action="\/api\/teams\/course-assignments"/);
 assert.match(component,/name="return_to" value="suite360"/);
 assert.match(component,/name="target" value=\{person\}/);
 assert.match(component,/disabled=\{!person&&!team\}/);
 assert.match(component,/data\.assignments\.map/);
 assert.match(page,/courseAssignmentsEnabled\(\)/);
 assert.match(page,/courseAssignmentContext\(org\)/);
 assert.match(page,/projectEnterpriseCoursePanel/);
 assert.match(api,/trustedWorkspaceMutation/);
 assert.match(api,/assign_published_course/);
 assert.match(api,/p_actor:session\.user\.id/);
 assert.match(api,/return_to/);
 assert.match(api,/vista','operacion'/);
 assert.match(shell,/EnterpriseCourseOperations/);
 assert.doesNotMatch(component,/Math\.random|demoCausalSignals|localStorage|sessionStorage|fetch\(/);
});
