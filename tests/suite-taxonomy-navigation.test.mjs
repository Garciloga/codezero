import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SUITE_CATALOG,suiteForHref,organizeSuiteNavigation} from '../lib/suite-navigation.ts';
import {navigationForWorkspace} from '../lib/navigation-workspaces.ts';
import {orbitNavigation,orbitGroupIcon} from '../lib/orbit-navigation.ts';

const org='11111111-1111-4111-8111-111111111111';
const base={organizationId:org,role:'owner',operatorRole:'owner',canViewTeams:true,
  courses:true,workshops:true,courseAssignments:true,playbooks:true,league:true,ecosystem:true,
  roleTraining:true,prisma:true,prismaExperience:true,prismaAcademy:true,
  advanced:true,performance:true,timeTracking:true,talent:true};

const hrefs=(groups)=>groups.flatMap(g=>g.items.map(i=>i[1]));
const inGroup=(groups,title,url)=>groups.some(g=>g.title===title&&g.items.some(i=>i[1]===url));

test('eight commercially groupable suites plus private and transverse homes',()=>{
 const commercial=SUITE_CATALOG.filter(s=>s.customerFacing).map(s=>s.id);
 assert.deepEqual(commercial,['academy','prisma','skills','growth','people','workforce','intelligence','talent']);
 assert.equal(SUITE_CATALOG.find(s=>s.id==='operator')?.customerFacing,false);
 const iconSource=readFileSync(new URL('../app/components/line-icon.tsx',import.meta.url),'utf8');
 for(const s of SUITE_CATALOG) {
   assert.ok(orbitGroupIcon(s.title)!=='',s.title);
   if(s.icon!=='compass')assert.ok(iconSource.includes(s.icon+':'),s.icon);
 }
});

test('specific deep links map to a functional owner, not to a generic teams bucket',()=>{
 const expectations=[
  ['/inicio?vista=alumno','home'], ['/courses','academy'],
  ['/detroid/experiencia','prisma'], ['/detroid/conversaciones','prisma'],
  ['/competencies','skills'], ['/pasaporte','skills'], ['/project-proof','skills'],
  ['/plan-90','growth'], ['/mentoring','growth'], ['/oportunidades','growth'],
  ['/one-on-one','people'], ['/desempeno','people'],
  ['/asistencia?empresa='+org,'workforce'],
  ['/asistencia/equipo?empresa='+org,'workforce'],
  ['/ajustes?empresa='+org+'#asistencia','workforce'],
  ['/teams/'+org+'/academy','academy'], ['/teams/'+org+'/training-campaigns','academy'],
  ['/teams/'+org+'/organization','people'], ['/teams/'+org+'/onboarding','people'],
  ['/teams/'+org+'/one-on-ones','people'],
  ['/teams/'+org+'/project-proof','skills'], ['/teams/'+org+'/skills','skills'],
  ['/teams/'+org+'/growth-plan','growth'],
  ['/teams/'+org+'/radar','intelligence'], ['/teams/'+org+'/impact','intelligence'],
  ['/teams/'+org+'/succession','intelligence'], ['/teams/'+org+'/monthly','intelligence'],
  ['/teams/'+org+'/billing','account'], ['/teams/'+org+'/permissions','account'],
  ['/admin/crm','operator'], ['/admin/talent/sourcing','operator'],
  ['/talent/operaciones','talent'], ['/talent/on-demand','talent'],
  ['/ajustes?empresa='+org,'account'], ['/help','account'],
  ['/new-surface','other']
 ];
 for(const [href,id] of expectations)assert.equal(suiteForHref(href),id,href);
});

test('regrouping preserves destination URL and does not grant a module',()=>{
 const source=[
  {title:'mixed',items:[['Academy','/teams/'+org+'/academy','academy'],['ROI','/teams/'+org+'/impact','analytics'],['Checking','/asistencia?empresa='+org,'clock']]},
  {title:'repeat',items:[['Academy duplicate','/teams/'+org+'/academy','academy'],['Nara docs','/new-future-module','help']]}
 ];
 const result=organizeSuiteNavigation(source);
 assert.equal(hrefs(result).length,4);
 assert.deepEqual(new Set(hrefs(result)),new Set(['/teams/'+org+'/academy','/teams/'+org+'/impact','/asistencia?empresa='+org,'/new-future-module']));
 assert.ok(inGroup(result,'ACADEMY','/teams/'+org+'/academy'));
 assert.ok(inGroup(result,'BUSINESS INTELLIGENCE','/teams/'+org+'/impact'));
 assert.ok(inGroup(result,'CLOCK IN · TIME TRACKING','/asistencia?empresa='+org));
 assert.ok(inGroup(result,'OTRAS HERRAMIENTAS','/new-future-module'));
 assert.deepEqual(orbitNavigation(source),result);
});

test('real menus keep separate role permissions and only show nonempty suites',()=>{
 const workspaces=['personal','team','company','platform'];
 for(const workspace of workspaces){
  const nav=navigationForWorkspace(base,workspace);
  assert.ok(nav.length,workspace);
  assert.ok(nav.every(g=>g.items.length>0),workspace);
  assert.equal(hrefs(nav).length,new Set(hrefs(nav)).size,'duplicate menu route: '+workspace);
  assert.ok(nav.every(g=>SUITE_CATALOG.some(s=>s.title===g.title)||['CLOCK IN · TIME TRACKING','TIME OFF'].includes(g.title)),workspace);
 }
 const personal=navigationForWorkspace({...base,role:'learner',operatorRole:null,canViewTeams:false,timeTracking:false,talent:false},'personal');
 assert.ok(!hrefs(personal).some(h=>h.startsWith('/admin')||h.startsWith('/asistencia')||h.startsWith('/talent')));
 assert.equal(navigationForWorkspace({...base,role:'learner',operatorRole:null,canViewTeams:false},'company').length,0);
 const company=navigationForWorkspace({...base,operatorRole:null},'company');
 assert.ok(inGroup(company,'ACADEMY','/teams/'+org+'/academy'));
 assert.ok(inGroup(company,'CLOCK IN · TIME TRACKING','/asistencia/equipo?empresa='+org));
 assert.ok(inGroup(company,'TIME OFF','/time-off?empresa='+org));
 assert.ok(inGroup(company,'BUSINESS INTELLIGENCE','/teams/'+org+'/impact'));
 assert.ok(!hrefs(company).some(h=>h.startsWith('/admin/')));
 const platform=navigationForWorkspace(base,'platform');
 assert.ok(inGroup(platform,'OPERACIÓN GARCILOGA','/admin/crm'));
 assert.ok(!hrefs(platform).some(h=>h.startsWith('/teams/')));
});
