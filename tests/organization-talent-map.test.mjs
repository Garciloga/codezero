import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {organizationCommandData} from '../lib/organization-command.ts';
import {homeInsights} from '../lib/home-insights.ts';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const member=(user_id,job_title,reports_to=null)=>({user_id,display_name:user_id,job_title,role:'learner',reports_to,active:true});
test('Talent Map shows current job independently of career goal and isolates other companies',()=>{
 const people=[member('manager','Team Leader'),member('employee','Customer Success','manager')];
 const insights=homeInsights({organizationId:'company-one',viewerId:'manager',mode:'company',now:'2026-10-30T10:00:00Z',members:people.map(p=>({user_id:p.user_id,display_name:p.display_name,learning_position_key:null})),assignments:[],results:[],history:[],profiles:[],plans:[],teams:[],teamMembers:[],errors:[]});
 const out=organizationCommandData({org:'company-one',name:'Empresa',viewer:'manager',role:'manager',directory:people,people,insights,grants:[],teamMembers:[],careerRows:[
  {user_id:'employee',career_target_title:'Account Manager',learning_route_title:'Customer Success'},
  {user_id:'not-allowed',career_target_title:'CEO confidencial',learning_route_title:'Private'},
 ]});
 const employee=out.people.find(p=>p.id==='employee');
 assert.equal(employee.position,'Customer Success');
 assert.equal(employee.targetTitle,'Account Manager');
 assert.equal(employee.learningRoute,'Customer Success');
 assert.equal(out.viewerRole,'manager');
 assert.equal(out.viewerId,'manager');
 assert.doesNotMatch(JSON.stringify(out),/CEO confidencial|Private|not-allowed/);
 assert.deepEqual(out.people.map(p=>p.id),['manager','employee']);
});
test('Missing or unauthorized career data never fabricates a target or learning progress',()=>{
 const people=[member('employee','Account Manager')];
 const insights=homeInsights({organizationId:'org',viewerId:'employee',mode:'company',now:'2026-10-30T10:00:00Z',members:[{user_id:'employee',display_name:'employee',learning_position_key:null}],assignments:[],results:[],history:[],profiles:[],plans:[],teams:[],teamMembers:[],errors:[]});
 const out=organizationCommandData({org:'org',name:'Empresa',viewer:'employee',role:'learner',directory:people,people,insights,grants:[],teamMembers:[],careerRows:[],careerError:true});
 assert.equal(out.people[0].targetTitle,null);
 assert.equal(out.people[0].learningRoute,null);
 assert.equal(out.people[0].percent,null);
 assert.ok(out.errors.includes('career-target'));
});
test('Career changes are server-validated, managed and audited; training position remains separate',()=>{
 const sql=read('supabase/migrations/20261030170000_orbit_x_talent_map_career_target.sql');
 const api=read('app/api/teams/career-target/route.ts');
 const map=read('app/components/enterprise/organization-command-explorer.tsx');
 assert.match(sql,/organization_access a/);
 assert.match(sql,/a\.can_manage/);
 assert.match(sql,/p_actor = p_target/);
 assert.match(sql,/job_title = normalized_job, career_target_title = normalized_goal/);
 assert.match(sql,/organization_audit_log/);
 assert.match(api,/trustedWorkspaceMutation/);
 assert.match(api,/createAdminSupabase\(\)\.rpc\('set_organization_talent_profile'/);
 assert.match(map,/Puesto actual del empleado/);
 assert.match(map,/Objetivo profesional \(opcional\)/);
 assert.match(map,/Ruta formativa asignada/);
 assert.match(map,/No mide preparación para un ascenso/);
});
test('Talent Map supports 2D, 3D, list and Android, with contrast and reduced motion',()=>{
 const map=read('app/components/enterprise/organization-command-explorer.tsx');
 const css=read('app/organization-command.css');
 const scene=read('app/components/enterprise/organization-command-scene.tsx');
 assert.match(map,/setMode\('2d'\)/);
 assert.match(map,/setMode\('list'\)/);
 assert.match(map,/setMode\(CSS\.supports/);
 assert.match(map,/gx-talent-mobile-list/);
 assert.match(scene,/TalentPersonCard/);
 assert.match(css,/@media\(max-width:720px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css, /focus-visible/);
});

test('Individual invitations capture a real position and optional goal with transactional acceptance',()=>{
 const form=read('app/teams/[organizationId]/[section]/page.tsx');
 const api=read('app/api/teams/manage/route.ts');
 const sql=read('supabase/migrations/20261030170000_orbit_x_talent_map_career_target.sql');
 // The invitation form uses the shared app/ui TextField (React Aria): it renders a text input and
 // maps isRequired to the native required attribute.
 assert.match(form,/<TextField label="Puesto actual del empleado" name="job_title"[^>]*\bisRequired\b/);
 assert.match(form,/<TextField label="Puesto objetivo de desarrollo" mark="optional" name="career_target_title"/);
 assert.doesNotMatch(form,/name="career_target_title"[^>]*\bisRequired\b/);
 assert.match(form,/Rol de acceso/);
 assert.match(api,/create_company_invitation_with_profile/);
 assert.match(api,/jobTitle.length>120/);
 assert.match(sql,/create or replace function public.create_company_invitation_with_profile/);
 assert.match(sql,/public.create_company_invitation\(p_org,p_actor,p_email,p_role,p_reports,p_team\)/);
 assert.match(sql,/after update of accepted_user_id/);
 assert.match(sql,/career_target_title=coalesce\(new.career_target_title,career_target_title\)/);
});
