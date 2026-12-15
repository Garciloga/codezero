import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {availableWorkspaces,permittedWorkspace,navigationForWorkspace,workspaceFromRoute,publicTalentRoute,workspaceOrganizationFromRoute} from '../lib/navigation-workspaces.ts';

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

test('Talent entry points follow the runtime flag and staff sourcing never appears in enterprise menus',()=>{
 for(const workspace of ['personal','team','company','platform']){
  const c=config('owner',{operatorRole:'owner',talent:true});
  for(const href of ['/talent','/talent/planes','/talent/operaciones'])assert.ok(paths(c,workspace).includes(href),workspace+': '+href);
  assert.equal(paths(c,workspace).includes('/admin/talent/sourcing'),workspace==='platform');
  assert.ok(!paths({...c,talent:false},workspace).some(href=>href.startsWith('/talent')||href==='/admin/talent/sourcing'));
 }
 const ordinary=config(null,{talent:true});
 assert.ok(paths(ordinary,'personal').includes('/talent'));
 assert.ok(!paths(ordinary,'personal').some(href=>href.startsWith('/admin/')));
 const english=navigationForWorkspace(config('owner',{talent:true,locale:'en'}),'company');
 assert.ok(english.some(group=>group.items.some(([label])=>label==='Talent plans')));
});
test('Talent public pages keep a public header while private tools preserve their organization and workspace',()=>{
 for(const href of ['/talent','/talent/planes','/talent/privacy','/talent/services/search','/talent/roles/manager_team_lead'])assert.equal(publicTalentRoute(href),true);
 for(const href of ['/talent/operaciones','/talent/operaciones/'+org,'/talent/'+org+'/hiring','/talent/candidate/'+org,'/talent/desarrollo','/talent/finance'])assert.equal(publicTalentRoute(href),false);
 assert.equal(workspaceOrganizationFromRoute('/talent/operaciones/'+org),org);
 assert.equal(workspaceOrganizationFromRoute('/talent/'+org+'/assessment'),org);
 assert.equal(workspaceOrganizationFromRoute('/talent/candidate/'+org),org);
 assert.equal(workspaceOrganizationFromRoute('/talent/planes'),undefined);
 assert.equal(workspaceFromRoute('/talent/operaciones/'+org),'company');
 assert.equal(workspaceFromRoute('/talent/'+org+'/hiring'),'team');
 assert.equal(permittedWorkspace(workspaceFromRoute('/talent/operaciones'),availableWorkspaces(config('learner'))),'personal');
});

test('mobile scope filters administrative destinations without mutating desktop navigation',async()=>{
 const {mobileOperationalGroups,isWebOnlyMobileDestination}=await import('../lib/mobile-operational-navigation.ts');
 const c=config('owner',{operatorRole:'owner',timeTracking:true,performance:true,inventoryAssets:true,inventoryOperations:true});
 const webOnly=['/admin/crm','/inicio?vista=admin','/ajustes?empresa='+org+'#asistencia','/time-off/configuracion?empresa='+org,'/time-off/operaciones?empresa='+org,'/asistencia/rotaciones?empresa='+org,'/desempeno/360','/desempeno/analitica','/teams/'+org+'/licenses','/teams/'+org+'/permissions','/teams/'+org+'/billing'];
 const operational=['/asistencia?empresa='+org,'/asistencia/equipo?empresa='+org,'/asistencia/quiosco?empresa='+org,'/time-off/aprobaciones?empresa='+org,'/time-off/ciclos?empresa='+org,'/inventario?empresa='+org,'/documentos?empresa='+org,'/desempeno/evaluacion/abc','/desempeno/1-a-1','/profile','/notifications','/ajustes'];
 for(const href of webOnly)assert.equal(isWebOnlyMobileDestination(href),true,href);
 for(const href of operational)assert.equal(isWebOnlyMobileDestination(href),false,href);
 for(const workspace of options(c)){
  const original=navigationForWorkspace(c,workspace);
  const before=JSON.stringify(original);
  const filtered=mobileOperationalGroups(original);
  assert.equal(JSON.stringify(original),before);
  assert.ok(filtered.every(g=>g.items.length>0&&g.items.every(item=>!isWebOnlyMobileDestination(item[1]))));
 }
 assert.ok(paths(c,'company').includes('/teams/'+org+'/billing'));
 assert.ok(paths(c,'platform').includes('/admin/crm'));
});
