import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {availableWorkspaces,permittedWorkspace,navigationForWorkspace,workspaceFromRoute} from '../lib/navigation-workspaces.ts';

const org='11111111-1111-4111-8111-111111111111';
const outsiderOrg='22222222-2222-4222-8222-222222222222';
const config=(role=null,additional={})=>({
 organizationId:role?org:null,role,operatorRole:null,canViewTeams:false,
 courses:true,workshops:true,courseAssignments:true,playbooks:true,league:true,ecosystem:true,
 roleTraining:true,prisma:true,prismaExperience:true,prismaAcademy:true,advanced:true,...additional
});
const options=(c)=>availableWorkspaces(c).map(o=>o.id);
const menu=(c,w)=>navigationForWorkspace(c,w).flatMap(g=>g.items);
const paths=(c,w)=>menu(c,w).map(row=>row[1]);

test('individual has personal only, with complete professional journey and no enterprise href',()=>{
 const c=config();
 assert.deepEqual(options(c),['personal']);
 assert.deepEqual(navigationForWorkspace(c,'company'),[]);
 assert.deepEqual(navigationForWorkspace(c,'team'),[]);
 assert.equal(permittedWorkspace('company',availableWorkspaces(c)),'personal');
 for(const url of ['/inicio?vista=alumno','/plan-90','/practicar','/detroid','/detroid/conversaciones','/pasaporte','/suite-desarrollo']){
  assert.ok(paths(c,'personal').includes(url),url);
 }
 assert.ok(paths(c,'personal').every(x=>!x.startsWith('/teams/')));
});
test('learner membership does not create team oversight without an explicit grant',()=>{
 const c=config('learner');
 assert.deepEqual(options(c),['personal']);
 assert.equal(menu(c,'team').length,0);
 assert.equal(menu(c,'company').length,0);
 assert.ok(paths(c,'personal').includes('/teams/'+org+'/my-onboarding'));
 assert.ok(!paths(c,'personal').includes('/teams/'+org+'/billing'));
});
test('explicit team viewer gets team read navigation without manager actions',()=>{
 const c=config('learner',{canViewTeams:true});
 assert.deepEqual(options(c),['personal','team']);
 const href=paths(c,'team').join(' ');
 assert.match(href,/\/progress/);
 assert.doesNotMatch(href,/\/assign(?:\s|$)/);
 assert.doesNotMatch(href,/\/training-campaigns/);
 assert.doesNotMatch(href,/\/growth-plan/);
 assert.ok(!href.includes(outsiderOrg));
});
test('manager keeps a separate personal experience; cannot see company billing',()=>{
 const c=config('manager');
 assert.deepEqual(options(c),['personal','team']);
 assert.ok(paths(c,'personal').includes('/plan-90'));
 assert.ok(paths(c,'personal').includes('/detroid'));
 assert.ok(paths(c,'team').includes('/teams/'+org+'/growth-plan'));
 assert.ok(paths(c,'team').includes('/teams/'+org+'/training-campaigns'));
 assert.ok(!paths(c,'team').includes('/teams/'+org+'/billing'));
 assert.equal(menu(c,'company').length,0);
});
test('admin sees enterprise with ROI but no owner-only billing',()=>{
 const c=config('admin');
 assert.deepEqual(options(c),['personal','team','company']);
 assert.ok(paths(c,'company').includes('/teams/'+org+'/impact'));
 assert.ok(!paths(c,'company').includes('/teams/'+org+'/billing'));
 assert.ok(!paths(c,'company').some(href=>href.startsWith('/admin/')));
});
test('company owner sees company billing but platform role requires separate explicit privilege',()=>{
 const c=config('owner');
 assert.deepEqual(options(c),['personal','team','company']);
 assert.ok(paths(c,'company').includes('/teams/'+org+'/billing'));
 assert.equal(menu(c,'platform').length,0);
 const privileged=config('owner',{operatorRole:'owner'});
 assert.deepEqual(options(privileged),['personal','team','company','platform']);
 assert.ok(paths(privileged,'platform').includes('/admin/p0-discounts'));
 assert.ok(!paths(privileged,'company').some(href=>href.startsWith('/admin/')));
});
test('scope confinement and advanced feature gate',()=>{
 const c=config('manager',{advanced:false});
 assert.ok(!paths(c,'team').some(p=>p.includes('training-campaigns')||p.includes('growth-plan')));
 assert.ok(!paths(c,'personal').some(p=>p.includes('mentor-match')||p.includes('mentoring-sessions')));
 for(const role of ['owner','admin','manager','supervisor','learner']){
  const cc=config(role);
  for(const w of options(cc))for(const href of paths(cc,w)){
   assert.ok(!href.includes(outsiderOrg));
   if(href.startsWith('/teams/'))assert.ok(href.startsWith('/teams/'+org),href);
  }
 }
});
test('route attribution and fallback are safe for direct deep links',()=>{
 assert.equal(workspaceFromRoute('/inicio','?vista=alumno'),'personal');
 assert.equal(workspaceFromRoute('/inicio','?vista=manager'),'team');
 assert.equal(workspaceFromRoute('/inicio','?vista=empresa'),'company');
 assert.equal(workspaceFromRoute('/inicio','?vista=admin'),'platform');
 assert.equal(workspaceFromRoute('/admin/clients'),'platform');
 assert.equal(workspaceFromRoute('/teams/'+org+'/impact'),'company');
 assert.equal(workspaceFromRoute('/teams/'+org+'/progress'),'team');
 assert.equal(workspaceFromRoute('/pasaporte'),null);
 assert.equal(permittedWorkspace('platform',availableWorkspaces(config('learner'))),'personal');
});

test('production support menu reaches an existing owner-authorized inbox; sandbox-only operator desk remains isolated',()=>{
 const c=config('owner',{operatorRole:'owner'});
 const platform=menu(c,'platform');
 assert.ok(platform.some(([label,href])=>label==='Soporte y tickets' && href==='/admin#support-tickets'));
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const admin=read('app/admin/page.tsx');
 const operator=read('app/admin/support/page.tsx');
 const detail=read('app/admin/support/[id]/page.tsx');
 const prodAction=read('app/api/admin/support/tickets/update/route.ts');
 assert.match(admin,/id="support-tickets"/);
 assert.match(admin,/!supportOpsDraftEnabled/);
 assert.match(admin,/href="\/admin\/support"/); // Sandbox shortcut is separately guarded.
 assert.match(operator,/if\(!enabled\(\)\) redirect\('\/admin#support-tickets'\)/);
 assert.match(operator,/CODEZERO_ENVIRONMENT==='sandbox'&&process\.env\.GARCILOGA_SUPPORT_OPERATOR_DESK==='1'/);
 assert.match(detail,/if\(!enabled\(\)\) notFound\(\)/);
 assert.match(prodAction,/requireAdmin\(user\.id\)/);
 assert.match(prodAction,/mutate_support_ticket/);
});
test('destinations kept from the previous menu stay reachable only behind their original gates',()=>{
 for(const w of ['personal','team','company']){
  const c=config('owner');
  assert.ok(paths(c,w).includes('/resources'),w);
  assert.ok(paths(c,w).includes('/descargas'),w);
 }
 assert.ok(paths(config('learner'),'personal').includes('/teams/'+org+'/league'));
 assert.ok(!paths(config('learner',{league:false}),'personal').includes('/teams/'+org+'/league'));
 assert.ok(paths(config(),'personal').every(x=>!x.includes('/league')));
 const approval='/role-training/approval-flow?organization_id='+org;
 assert.ok(paths(config('manager'),'team').includes(approval));
 assert.ok(!paths(config('manager',{roleTraining:false}),'team').includes(approval));
 assert.ok(!paths(config('learner',{canViewTeams:true}),'team').includes(approval));
 assert.ok(!paths(config('learner'),'personal').includes(approval));
});
