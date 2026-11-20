import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FEATURE_CATALOG,customerFeatures,featureById} from '../lib/feature-catalog.ts';
import {companyFeatureState} from '../lib/feature-access-view.ts';
import {SUITE_CATALOG,suiteForHref} from '../lib/suite-navigation.ts';
import {navigationForWorkspace} from '../lib/navigation-workspaces.ts';

const load=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const actor='22222222-2222-4222-8222-222222222222';

test('unique stable feature IDs and valid dependencies across the eight suites',()=>{
 const ids=new Set(FEATURE_CATALOG.map(f=>f.id));
 assert.equal(ids.size,FEATURE_CATALOG.length);
 assert.ok(FEATURE_CATALOG.length>=40,'catalog covers core modules');
 const suites=SUITE_CATALOG.filter(s=>s.customerFacing).map(s=>s.id);
 assert.equal(suites.length,8);
 for(const suite of suites)assert.ok(customerFeatures(suite).length>=3,suite);
 for(const f of FEATURE_CATALOG){
  assert.match(f.id,/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/);
  assert.ok(suites.includes(f.suite),f.id);
  assert.match(f.module,/^[a-z][a-z0-9_]*$/);
  assert.ok(f.title.length>=3 && f.description.length>10,f.id);
  assert.equal(featureById(f.id),f);
  for(const dep of f.dependencies){assert.ok(ids.has(dep),f.id+' depends on '+dep);assert.notEqual(dep,f.id);}
  if(f.stage==='planned')assert.equal(f.routePattern,null,f.id);
  else assert.ok(f.routePattern?.startsWith('/'),f.id);
  assert.ok(f.entitlementKey===null||typeof f.entitlementKey==='string',f.id+' entitlement must be string or null');
  assert.ok(Array.isArray(f.dependencies),f.id+' dependencies must be array');
  if(f.entitlementKey)assert.equal(f.billingOwner,'company_contract',f.id);
 }
 assert.equal(featureById('unknown.feature.key'),null);
 assert.ok(!FEATURE_CATALOG.some(f=>/harkat|owner\.finance|nara\.copilot/i.test(f.id)));
});

test('dependency arrays cannot masquerade as commercial entitlement keys',()=>{
 const expected={
  'academy.assignments.manage':['academy.corporate.open'],
  'academy.campaigns.manage':['academy.assignments.manage'],
  'prisma.decisions.explore':['prisma.scenarios.open'],
  'prisma.evidence.review':['prisma.scenarios.open'],
  'skills.projectproof.team':['skills.projectproof.personal'],
  'growth.plan90.team':['growth.plan90.view']
 };
 for(const [id,deps] of Object.entries(expected)){
  const item=featureById(id);
  assert.ok(item,id);
  assert.equal(item.entitlementKey,null,id+' may not carry a dependency as entitlement');
  assert.deepEqual([...item.dependencies],deps,id+' dependency contract');
 }
});

test('company module links use the shared taxonomy',()=>{
 assert.equal(suiteForHref('/teams/'+org+'/capabilities'),'account');
 const config={organizationId:org,role:'owner',canViewTeams:true,operatorRole:null,talent:false,
  courses:true,workshops:true,courseAssignments:true,playbooks:true,league:true,ecosystem:true,
  roleTraining:true,prisma:true,prismaExperience:true,prismaAcademy:true,
  advanced:true,performance:true,timeTracking:true};
 const company=navigationForWorkspace(config,'company').flatMap(g=>g.items.map(i=>i[1]));
 assert.ok(company.includes('/teams/'+org+'/capabilities'));
 assert.equal(company.filter(u=>u==='/teams/'+org+'/capabilities').length,1);
 const learner=navigationForWorkspace({...config,role:'learner',canViewTeams:false},'company');
 assert.deepEqual(learner,[]);
});

test('display cannot turn a route into a license or a user into another seat',()=>{
 const clock=featureById('workforce.clockin.record');
 const future=featureById('workforce.timeoff.manage');
 const academy=featureById('academy.courses.browse');
 assert.ok(clock&&future&&academy);
 const denied={verified:false,actorId:actor,entitlements:[],seats:[]};
 assert.equal(companyFeatureState(future,denied),'planned');
 assert.equal(companyFeatureState(academy,denied),'commercial_mapping_pending');
 assert.equal(companyFeatureState(clock,denied),'verification_unavailable');
 const zero={...denied,verified:true};
 assert.equal(companyFeatureState(clock,zero),'not_recorded');
 const entitlement={entitlement_key:'time_tracking',active:true,valid_until:null,seat_limit:1};
 const noSeat={...zero,entitlements:[entitlement],seats:[{entitlement_key:'time_tracking',user_id:org}]};
 assert.equal(companyFeatureState(clock,noSeat),'seat_not_assigned');
 assert.equal(companyFeatureState(clock,{...noSeat,seats:[{entitlement_key:'time_tracking',user_id:actor}]}),'right_registered');
 assert.equal(companyFeatureState(clock,{...zero,entitlements:[{...entitlement,seat_limit:0}]}),'right_registered');
 assert.equal(companyFeatureState(clock,{...zero,entitlements:[{...entitlement,active:false}]}),'expired');
 assert.equal(companyFeatureState(clock,{...zero,entitlements:[{...entitlement,valid_until:'2020-01-01T00:00:00Z'}]}),'expired');
});

test('company capability inventory is read only, tenant-scoped and fails safely',()=>{
 const page=load('app/teams/[organizationId]/capabilities/page.tsx');
 assert.match(page,/companyContext\(org\)/);
 assert.match(page,/if\(!ctx\)notFound\(\)/);
 assert.match(page,/ctx\.supabase\.from\('organization_module_entitlements'\)/);
 assert.match(page,/\.eq\('organization_id',org\)/);
 assert.match(page,/\.eq\('user_id',ctx\.user\.id\)/);
 assert.match(page,/verified:!internal/);
 assert.match(page,/companyFeatureState\(feature,snapshot\)/);
 assert.doesNotMatch(page,/createAdminSupabase\s*\(|checkout\s*\(|\.insert\s*\(|\.update\s*\(/);
 const company=load('app/teams/[organizationId]/modules/page.tsx');
 const personal=load('app/my-modules/page.tsx');
 assert.ok(company.includes("'/capabilities'"));
 assert.ok(personal.includes("'/capabilities'"));
});

test('360 group cycles and Screening appear only for owner/admin with the module active',()=>{
 const base={organizationId:org,role:'owner',canViewTeams:true,operatorRole:null,talent:false,
  courses:false,workshops:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false,
  roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false,performance:true,timeTracking:false,screening:true};
 const links=c=>navigationForWorkspace(c,'company').flatMap(g=>g.items.map(i=>i[1]));
 assert.ok(links(base).includes('/desempeno/360?empresa='+org));
 assert.ok(links(base).includes('/screening?empresa='+org));
 assert.ok(!links({...base,performance:false}).some(u=>u.startsWith('/desempeno/360')));
 assert.ok(!links({...base,screening:false}).some(u=>u.startsWith('/screening')));
 const manager=navigationForWorkspace({...base,role:'manager'},'company').flatMap(g=>g.items.map(i=>i[1]));
 assert.ok(!manager.some(u=>u.startsWith('/desempeno/360')||u.startsWith('/screening')));
 assert.equal(suiteForHref('/screening/abc'),'people');
 assert.equal(suiteForHref('/desempeno/360?empresa='+org),'people');
});
