import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {safeResourceUrl,validateCompanyContent,companyContentFromForm,MAX_COMPANY_LESSONS} from '../lib/company-course-content.ts';
const draft={title:'Curso privado de servicio',summary:'Aprender el procedimiento interno del equipo antes de atender clientes.',lessons:[]};
const lesson={title:'Primer contacto',body:'Primero confirmar el problema y documentarlo con precisión.',minutes:15,resourceUrl:null};
test('drafts may start empty but cannot be submitted without lessons',()=>{
 assert.ok(validateCompanyContent(draft,true));
 assert.equal(validateCompanyContent(draft),null);
 assert.ok(validateCompanyContent({...draft,lessons:[lesson]}));
});
test('lessons reject malformed titles, empty bodies, invalid minutes and excessive content',()=>{
 for(const bad of [{title:'x'},{body:'short'},{minutes:0},{minutes:241},{minutes:1.2},{resourceUrl:'javascript:alert(1)'},{resourceUrl:'http://example.com'},{resourceUrl:'https://user:pass@example.com'}]){
  assert.equal(validateCompanyContent({...draft,lessons:[{...lesson,...bad}]}),null,JSON.stringify(bad));
 }
 assert.equal(validateCompanyContent({...draft,lessons:Array(MAX_COMPANY_LESSONS+1).fill(lesson)}),null);
 assert.equal(safeResourceUrl('https://example.com/video'),'https://example.com/video');
});
test('form parsing skips empty slots and retains aligned lessons',()=>{
 const form=new FormData();form.set('title',draft.title);form.set('summary',draft.summary);
 for(const [title,body,minutes,url] of [['','','10',''],[lesson.title,lesson.body,'15','https://example.com/video'],['','','10','']]){
  form.append('lesson_title',title);form.append('lesson_body',body);form.append('lesson_minutes',minutes);form.append('lesson_url',url);
 }
 const parsed=companyContentFromForm(form);
 assert.equal(parsed?.lessons.length,1);
 assert.equal(parsed?.lessons[0].minutes,15);
 assert.equal(parsed?.lessons[0].resourceUrl,'https://example.com/video');
 const invalid=new FormData();invalid.set('title',draft.title);invalid.set('summary',draft.summary);
 invalid.append('lesson_title',lesson.title);invalid.append('lesson_body',lesson.body);invalid.append('lesson_minutes','0');invalid.append('lesson_url','');
 assert.equal(companyContentFromForm(invalid),null);
});
test('database isolates private content and enforces approval/assignment/reading authorization',()=>{
 const sql=fs.readFileSync('supabase/migrations/20261101230000_company_course_publishing.sql','utf8');
 for(const table of ['company_authored_courses','company_course_assignments','company_course_lesson_reads']){
  assert.match(sql,new RegExp('alter table public\\.'+table+' enable row level security'));
 }
 assert.match(sql,/revoke all on public\.company_authored_courses/);
 assert.match(sql,/codezero_private\.can_manage_training\(p_org,p_actor\)/);
 assert.match(sql,/c\.created_by=p_actor/);
 assert.match(sql,/v_role not in\('owner','admin'\) or c\.created_by=p_actor/);
 assert.match(sql,/a\.viewer_id=p_actor and a\.target_id=target and a\.can_manage/);
 assert.match(sql,/where id=p_assignment and organization_id=p_org and user_id=p_actor and revoked_at is null/);
 assert.match(sql,/status='published'/);
});

test('team picker uses viewer-scoped organization oversight, never unrestricted service list',()=>{
 const helper=fs.readFileSync('lib/company-course-teams-server.ts','utf8');
 const page=fs.readFileSync('app/teams/[organizationId]/company-courses/[courseId]/page.tsx','utf8');
 assert.match(helper,/controllablePeerTeams\(fullView,org\)/);
 assert.match(helper,/organizationView\(org,/);
 assert.match(helper,/members\.every\(id=>visible\.has\(id\)\|\|id===context\.user\.id\)/);
 assert.match(page,/companyCourseTeamOptions\(teamContext,org\)/);
 assert.doesNotMatch(page,/eligibleToAssign\?admin\.from\('organization_teams'\)/);
});
