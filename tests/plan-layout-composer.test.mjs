import test from 'node:test';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {composeLayout,breadcrumbsFor,layoutCacheKey,classifyHref} from '../lib/plan-layout-composer.ts';
import {PROPOSED_PLANS,proposedPlansActive,moduleForHref} from '../lib/plan-layout-catalog.ts';
import {LAYOUT_LOCALES,LAYOUT_I18N_KEYS,layoutDictionary} from '../lib/plan-layout-i18n.ts';
import {quote,recommendPlan,duplicateChargeCheck} from '../lib/plan-quote.ts';

const T='/teams/11111111-1111-4111-8111-111111111111';
const AUTH=[{title:'x',items:[
 ['Inicio','/inicio','home'],['Personas',T+'/people','team'],['Asistencia','/asistencia','clock'],
 ['Time Off','/time-off','approval'],['Desempeño','/desempeno','competency'],['Prisma','/detroid','prisma'],
 ['Cursos','/courses','academy'],['Analytics','/analytics','analytics'],['Talent','/talent/buscar','person'],
 ['Screening','/screening','shield'],['Permisos',T+'/permissions','settings'],['Mi plan',T+'/mi-plan','settings'],
 ['Ayuda','/help','compass'],['Admin','/admin','administration'],['Finanzas','/talent/finance','x'],['Harkat','/harkat','x'],
 ['Inicio dup','/inicio','home']
]}];
const ctx=(o={})=>({session:'resolved',organizationId:'org1',plan:'core',contract:'verified',role:'admin',entitlements:[],
 seats:{purchased:5,assigned:3,userHasSeat:true},flags:{},locale:'es-MX',theme:'system',proposedPlansActive:true,...o});
const hrefs=l=>l.sidebar.flatMap(s=>s.items.map(i=>i.href));
const mods=l=>l.sidebar.map(s=>s.module);

test('never adds destinations absent from server-authorized input',()=>{
 for(const p of PROPOSED_PLANS)for(const role of ['owner','admin','manager','employee','guest']){
  const l=composeLayout([{title:'x',items:[['Inicio','/inicio','home']]}],ctx({plan:p.key,role}));
  assert.deepEqual(hrefs(l),['/inicio'],`${p.key}/${role}`);
 }
});
test('loading session or contract shows no restricted sections',()=>{
 assert.equal(composeLayout(AUTH,ctx({session:'loading'})).sidebar.length,0);
 assert.equal(composeLayout(AUTH,ctx({contract:'loading'})).state,'loading');
});
test('unverified contract does not degrade to Free; safe minimal surface',()=>{
 const l=composeLayout(AUTH,ctx({contract:'unverified'}));
 assert.equal(l.state,'unverified');assert.equal(l.plan,null);assert.notEqual(l.plan,'company_free');
 assert.deepEqual(new Set(mods(l)),new Set(['home','myplan','help']));assert.ok(l.notice);
 assert.equal(composeLayout(AUTH,ctx({contract:'expired'})).state,'expired');
});
test('operator, Harkat and internal finance never enter the operational menu',()=>{
 for(const p of PROPOSED_PLANS){const h=hrefs(composeLayout(AUTH,ctx({plan:p.key,role:'owner'})));
  for(const x of ['/admin','/harkat','/talent/finance'])assert.ok(!h.includes(x));}
});
test('base order per proposed plan',()=>{
 assert.deepEqual(mods(composeLayout(AUTH,ctx({plan:'company_free'}))),['home','people','clockin','timeoff','help','myplan','settings']);
 assert.deepEqual(mods(composeLayout(AUTH,ctx({plan:'core'}))),['home','people','timeoff','clockin','evaluations','prisma','help','myplan','settings']);
 assert.deepEqual(mods(composeLayout(AUTH,ctx({plan:'workforce'}))).slice(0,4),['home','clockin','timeoff','people']);
 assert.deepEqual(mods(composeLayout(AUTH,ctx({plan:'growth'}))).slice(0,4),['home','prisma','academy','evaluations']);
 assert.deepEqual(mods(composeLayout(AUTH,ctx({plan:'complete_360'}))).slice(0,4),['home','clockin','timeoff','evaluations']);
});
test('non-contracted modules disappear from menu and appear in Mi plan',()=>{
 const l=composeLayout(AUTH,ctx({plan:'core'}));
 assert.ok(!mods(l).includes('academy'));
 assert.equal(l.myPlan.find(m=>m.module==='academy').status,'not_contracted');
 assert.ok(l.upgrades.some(u=>u.plan==='growth'&&u.adds.includes('academy')));
});
test('screening has no shipped UI and is never shown as available',()=>{
 const l=composeLayout(AUTH,ctx({plan:'complete_360',role:'owner'}));
 assert.ok(!hrefs(l).includes('/screening'));
 assert.equal(l.myPlan.find(m=>m.module==='screening').status,'not_available_yet');
});
test('employee: no admin config, analytics or talent; manager sees analytics',()=>{
 const e=composeLayout(AUTH,ctx({plan:'complete_360',role:'employee'}));
 assert.ok(!hrefs(e).includes(T+'/permissions'));assert.ok(!mods(e).includes('analytics'));assert.ok(!mods(e).includes('talent'));
 assert.deepEqual(e.settingsSections,['profile','appearance','language']);assert.equal(e.upgrades.length,0);
 const m=composeLayout(AUTH,ctx({plan:'complete_360',role:'manager'}));
 assert.ok(mods(m).includes('analytics'));assert.ok(!hrefs(m).includes(T+'/permissions'));
 const a=composeLayout(AUTH,ctx({plan:'complete_360',role:'admin'}));
 assert.ok(hrefs(a).includes(T+'/permissions'));assert.ok(a.settingsSections.includes('seats'));
});
test('guest only sees home and help',()=>{
 assert.deepEqual(new Set(mods(composeLayout(AUTH,ctx({plan:'complete_360',role:'guest'})))),new Set(['home','help']));
});
test('employee without assigned seat loses operational modules',()=>{
 const l=composeLayout(AUTH,ctx({plan:'workforce',role:'employee',seats:{purchased:5,assigned:5,userHasSeat:false}}));
 assert.ok(!mods(l).includes('clockin'));
 assert.equal(l.myPlan.find(m=>m.module==='clockin').status,'requires_seat');
});
test('server flag off hides an included module',()=>{
 const l=composeLayout(AUTH,ctx({plan:'workforce',flags:{clockin:false}}));
 assert.ok(!mods(l).includes('clockin'));
 assert.equal(l.myPlan.find(m=>m.module==='clockin').status,'included_disabled');
});
test('legacy contracts and inactive proposal keep every authorized destination',()=>{
 for(const plan of ['free','starter','pro','enterprise']){
  const l=composeLayout(AUTH,ctx({plan,role:'owner'}));
  assert.equal(l.homeVariant,'legacy');assert.ok(hrefs(l).includes('/courses'));assert.ok(hrefs(l).includes('/analytics'));
 }
 const off=composeLayout(AUTH,ctx({plan:'core',proposedPlansActive:false}));
 assert.ok(hrefs(off).includes('/courses'));
});
test('switching organization/plan/seats/role changes the cache key',()=>{
 const base=layoutCacheKey(ctx());
 for(const o of [{organizationId:'org2'},{plan:'growth'},{role:'employee'},{seats:{purchased:6,assigned:3,userHasSeat:true}},{entitlements:['x']}])
  assert.notEqual(layoutCacheKey(ctx(o)),base);
});
test('dedupes hrefs, derives mobile tabs, search and breadcrumbs',()=>{
 const l=composeLayout(AUTH,ctx({plan:'workforce'}));
 assert.equal(hrefs(l).filter(h=>h==='/inicio').length,1);
 assert.ok(l.mobileTabs.length<=4);assert.equal(l.search.length,hrefs(l).length);
 assert.deepEqual(breadcrumbsFor(l,'/time-off').map(b=>b.label),['Time Off','Time Off']);
 assert.deepEqual(breadcrumbsFor(l,'/courses'),[]);
});
test('classification',()=>{
 assert.equal(moduleForHref('/admin/x'),null);assert.equal(classifyHref('/courses/a'),'academy');
 assert.equal(classifyHref(T+'/one-on-ones'),'evaluations');assert.equal(classifyHref('/unknown-x'),'other');
});
test('i18n complete in es-MX, en, pt, fr',()=>{
 assert.deepEqual(LAYOUT_LOCALES.sort(),['en','es-MX','fr','pt']);
 for(const l of LAYOUT_LOCALES)for(const k of LAYOUT_I18N_KEYS)assert.ok(layoutDictionary(l)[k],`${l}.${k}`);
 assert.equal(composeLayout(AUTH,ctx({locale:'fr'})).sidebar[0].title,'Accueil');
});
test('catalog: proposed, never chargeable, prices and minimums',()=>{
 const price=Object.fromEntries(PROPOSED_PLANS.map(p=>[p.key,[p.annualMonthlyEquivalentCents,p.monthlyCents]]));
 assert.deepEqual(price,{personal_free:[0,0],personal_aprende:[2900,3900],personal_profesional:[5900,7900],company_free:[0,0],core:[1900,2500],workforce:[2900,3900],growth:[4500,5900],complete_360:[5900,7900]});
 for(const p of PROPOSED_PLANS){assert.equal(p.authorizedForCharge,false);assert.equal(p.status,'approved_pending_certification');assert.equal(p.approval.ref,'OWNER-APPROVAL-2026-11-20');
  if(p.audience==='company'&&p.monthlyCents>0)assert.equal(p.minPaidSeats,5);}
 assert.equal(proposedPlansActive({}),false);
 assert.equal(proposedPlansActive({GARCILOGA_360_PLANS_APPROVED:'1'}),false);
});
test('quote: minimum seats, IVA, annual savings, simulation only',()=>{
 const q=quote('core',3,'annual');
 assert.equal(q.billableSeats,5);assert.equal(q.subtotalCents,1900*5*12);assert.equal(q.taxCents,Math.round(114000*0.16));
 assert.equal(q.annualSavingsCents,600*5*12);assert.equal(q.chargeable,false);assert.equal(q.mode,'simulation');
 assert.equal(quote('company_free',6,'monthly').errors[0],'SEATS_ABOVE_PLAN_MAX');
 assert.equal(quote('personal_aprende',1,'monthly').totalCents,3900+Math.round(3900*0.16));
});
test('recommendation picks cheapest covering plan',()=>{
 assert.equal(recommendPlan(['clockin','timeoff'],4,'annual').plan,'company_free');
 assert.equal(recommendPlan(['clockin','timeoff'],10,'annual').plan,'core');
 assert.equal(recommendPlan(['academy','analytics'],10,'annual').plan,'growth');
 assert.equal(recommendPlan(['academy'],1,'monthly','individual').plan,'personal_free');
});
test('duplicate charge prevention',()=>{
 const cur={plan:'core',billing:'annual',seats:5,status:'active'};
 assert.deepEqual(duplicateChargeCheck(cur,{plan:'core',billing:'annual',seats:5,idempotencyKey:'k'},new Set()),{ok:false,reason:'ALREADY_ACTIVE'});
 assert.deepEqual(duplicateChargeCheck(cur,{plan:'core',billing:'annual',seats:8,idempotencyKey:'k'},new Set(['k'])),{ok:false,reason:'DUPLICATE_REQUEST'});
 assert.deepEqual(duplicateChargeCheck(cur,{plan:'core',billing:'annual',seats:8,idempotencyKey:'k2'},new Set()),{ok:true,change:'seats_up'});
 assert.deepEqual(duplicateChargeCheck(null,{plan:'growth',billing:'monthly',seats:5,idempotencyKey:'k'},new Set()),{ok:true,change:'new'});
 assert.equal(duplicateChargeCheck(cur,{plan:'growth',billing:'annual',seats:5,idempotencyKey:''},new Set()).ok,false);
});

import {toSuiteGroups,layoutRoleFor} from '../lib/plan-layout-composer.ts';
import {readFileSync} from 'node:fs';
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('shell adapter keeps legacy destinations (plan=null) and maps roles',()=>{
 const l=composeLayout(AUTH,ctx({plan:null,role:'owner',proposedPlansActive:false}));
 const g=toSuiteGroups(l);
 assert.equal(g[0].title,'INICIO');
 for(const h of ['/courses','/analytics','/time-off'])assert.ok(g.flatMap(x=>x.items.map(i=>i[1])).includes(h));
 assert.equal(layoutRoleFor('supervisor',true),'manager');assert.equal(layoutRoleFor('learner',true),'employee');
 assert.equal(layoutRoleFor(null,false),'employee');assert.equal(layoutRoleFor('owner',true),'owner');
});
test('adaptive shell is off unless server env enables them',()=>{
 assert.match(src('app/layout.tsx'),/const adaptiveNavigation=process\.env\.GARCILOGA_ADAPTIVE_NAV==='1'/);assert.match(src('app/layout.tsx'),/adaptiveNavigation=\{adaptiveNavigation\}/);
 const shell=src('app/components/vivo-shell.tsx');
 assert.match(shell,/adaptiveNavigation=false/);assert.match(shell,/space==='platform'\?input/);assert.match(shell,/proposedPlansActive:false/);
});

import {planContextFromRows} from '../lib/plan-layout-context.ts';
const FUT='2999-01-01T00:00:00Z',PAST='2000-01-01T00:00:00Z';
test('server context: read failure is unverified, never Free',()=>{
 const c=planContextFromRows(null,null,'u',true);
 assert.equal(c.contract,'unverified');assert.equal(c.plan,null);
 assert.equal(composeLayout(AUTH,ctx({...c,plan:c.plan})).state,'unverified');
});
test('server context: only active, unexpired plan rows count',()=>{
 const rows=[{entitlement_key:'plan_pro',seat_limit:0,valid_until:FUT,active:true},{entitlement_key:'plan_enterprise',seat_limit:0,valid_until:PAST,active:true},{entitlement_key:'time_tracking',seat_limit:0,valid_until:FUT,active:false}];
 const c=planContextFromRows(rows,[],'u',false);
 assert.equal(c.plan,'pro');assert.deepEqual(c.entitlements,['plan_pro']);assert.equal(c.contract,'verified');
 assert.equal(planContextFromRows([],[],'u',false).plan,null);
});
test('server context: seat comes from the base plan row only',()=>{
 const rows=[{entitlement_key:'plan_enterprise',seat_limit:10,valid_until:FUT,active:true},{entitlement_key:'technical_teams',seat_limit:5,valid_until:FUT,active:true}];
 assert.equal(planContextFromRows(rows,[{entitlement_key:'plan_enterprise',user_id:'u'}],'u',false).seats.userHasSeat,true);
 assert.equal(planContextFromRows(rows,[{entitlement_key:'technical_teams',user_id:'u'}],'u',false).seats.userHasSeat,false);
 const addonOnly=[{entitlement_key:'plan_pro',seat_limit:0,valid_until:FUT,active:true},{entitlement_key:'technical_teams',seat_limit:5,valid_until:FUT,active:true}];
 assert.equal(planContextFromRows(addonOnly,[],'u',false).seats.userHasSeat,true);
 assert.equal(planContextFromRows(rows,[],'u',false).seats.purchased,10);
});
test('layout reads plan context only when the flag is on and scopes it to the selected org',()=>{
 const l=src('app/layout.tsx'),s=src('app/components/vivo-shell.tsx');
 assert.match(l,/adaptiveNavigation && user \? readPlanLayoutContext\(supabase, selectedPerfOrg, user\.id\) : null/);
 assert.match(s,/planContext&&org\?\.organization_id===selected/);
});

import {orderHomeLinks} from '../lib/plan-layout-composer.ts';
const QL=[{href:T+'/people',label:'Personas',hint:''},{href:T+'/skills',label:'Fortalezas',hint:''},{href:T+'/modules',label:'Módulos',hint:'x'},{href:T+'/permissions',label:'Permisos',hint:''}];
test('home quick links follow plan/role rules and never add links',()=>{
 const owner=orderHomeLinks(QL,ctx({plan:null,role:'owner'}));
 assert.deepEqual(owner.map(l=>l.label),['Personas','Fortalezas','Módulos','Permisos']);
 assert.equal(owner[2].hint,'x');
 const emp=orderHomeLinks(QL,ctx({plan:null,role:'employee'}));
 assert.ok(!emp.some(l=>l.label==='Permisos'||l.label==='Módulos'));
 assert.deepEqual(orderHomeLinks(QL,ctx({contract:'unverified'})).map(l=>l.label),['Módulos']);
 assert.deepEqual(orderHomeLinks(QL,ctx({session:'loading'})),[]);
 const home=src('app/inicio/company-home.tsx');
 assert.match(home,/GARCILOGA_ADAPTIVE_NAV === '1' && !quickLinks \? <AdaptiveQuickLinks/);
 assert.match(home,/quickLinks \?\? companyQuickLinks\(data\.base\)/);
});

import {renderMobileTabs} from './helpers/render-mobile-tabs.mjs';
test('mobile tabs: unchanged without adaptTabs; adaptTabs only drops, never adds',()=>{
 const org='11111111-1111-4111-8111-111111111111';
 const props={orgId:org,workspace:'company',companyTabAllowed:true};
 const plain=renderMobileTabs(props);
 assert.equal(renderMobileTabs({...props,adaptTabs:undefined}),plain);
 const employee=renderMobileTabs({...props,adaptTabs:tabs=>{const kept=new Set(orderHomeLinks(tabs,ctx({organizationId:org,plan:null,role:'employee'})).map(t=>t.href));return tabs.filter(t=>t.href.startsWith('/inicio')||kept.has(t.href));}});
 const count=h=>(h.match(/<a /g)||[]).length;
 assert.ok(count(employee)<=count(plain));
 assert.ok(!/\/impact"/.test(employee),'analytics tab hidden for employee');
 assert.match(employee,/vista=empresa/);
 const sh=src('app/components/vivo-shell.tsx');
 assert.match(sh,/adaptiveNavigation&&currentSpace!=='platform'\?/);assert.match(sh,/adaptTabs=\{adaptTabs\}/);
});

test('Mi plan stays reachable for every member role (criterion 4), not for guests',()=>{
 for(const [role,shown] of [['owner',true],['admin',true],['manager',true],['employee',true],['guest',false]])
  assert.equal(hrefs(composeLayout(AUTH,ctx({plan:'core',role}))).includes(T+'/mi-plan'),shown,role);
});
test('evidence document is up to date with the composer',()=>{
 const out=execFileSync(process.execPath,['scripts/plan-layout-evidence.mjs'],{cwd:new URL('..',import.meta.url),encoding:'utf8',stdio:['ignore','pipe','ignore']});
 assert.equal(src('docs/commercial/GARCILOGA_360_BLOQUE1_EVIDENCIA_DISTRIBUCION.md'),out);
});

import {proposedPlansPreview} from '../lib/plan-layout-preview.ts';
test('Mi plan: proposed 360 section is off by default, simulation-only and documented for Nara',()=>{
 assert.equal(proposedPlansPreview({}),false);assert.equal(proposedPlansPreview({GARCILOGA_360_PROPOSAL_PREVIEW:'1'}),true);
 const page=src('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(page,/proposedPlansPreview\(process\.env\)&&!internal/);
 assert.match(page,/Tu contrato vigente conserva sus condiciones/);assert.doesNotMatch(page,/checkout\.sessions|stripe\.prices/i);
 assert.match(page,/Nuevos planes Garciloga 360°/);
 assert.match(src('lib/usage-guides/admin.ts'),/«Nuevos planes Garciloga 360°»/);
});

test('360 cycles require >=12 licensed evaluated seats; only Growth/Complete admins see the gate',()=>{
 const g=n=>composeLayout(AUTH,ctx({plan:'growth',role:'owner',seats:{purchased:20,assigned:n,userHasSeat:true}})).review360;
 assert.deepEqual(g(11),{eligible:false,licensedSeats:11,minimum:12,missing:1});
 assert.equal(g(12).eligible,true);assert.equal(g(5).missing,7);
 assert.equal(composeLayout(AUTH,ctx({plan:'complete_360',role:'owner',seats:{purchased:5,assigned:5,userHasSeat:true}})).review360.eligible,false);
 assert.equal(composeLayout(AUTH,ctx({plan:'workforce',role:'owner'})).review360,null);
 assert.equal(composeLayout(AUTH,ctx({plan:'growth',role:'employee'})).review360,null);
 assert.equal(composeLayout(AUTH,ctx({plan:'growth',contract:'unverified'})).review360,null);
 for(const l of LAYOUT_LOCALES)assert.match(layoutDictionary(l).review360_blocked,/12/);
});

test('member Mi plan view is read-only and RLS-scoped',()=>{
 const page=src('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(page,/if\(!ctx\.manager\)return <MemberPlanView/);
 assert.match(page,/readPlanLayoutContext\(ctx\.supabase,org,ctx\.user\.id\)/);
 const view=page.slice(page.indexOf('function MemberPlanView'));
 assert.doesNotMatch(view,/EnterpriseCheckoutPicker|organization_contracts|quote\(|PROPOSED_PLANS/);
});


test('Screening appears only with its server flag and an authorized link',()=>{
 const off=composeLayout(AUTH,ctx({plan:'complete_360',role:'owner'}));
 assert.ok(!hrefs(off).includes('/screening'));
 const on=composeLayout(AUTH,ctx({plan:'complete_360',role:'owner',flags:{screening:true}}));
 assert.ok(hrefs(on).includes('/screening'));
 assert.equal(on.myPlan.find(m=>m.module==='screening').status,'included_active');
 assert.ok(!hrefs(composeLayout(AUTH,ctx({plan:'complete_360',role:'employee',flags:{screening:true}}))).includes('/screening'),'admin only');
 assert.ok(!hrefs(composeLayout(AUTH,ctx({plan:'core',role:'owner',flags:{screening:true}}))).includes('/screening'),'not in Core');
 assert.ok(!hrefs(composeLayout([{title:'x',items:[['Inicio','/inicio','']]}],ctx({plan:'complete_360',role:'owner',flags:{screening:true}}))).includes('/screening'),'never added');
  const serverLayout=src('app/layout.tsx');
  assert.match(serverLayout,/screeningEnabled\(\) && selectedPerfOrg/,'release flag is required');
  assert.match(serverLayout,/p_entitlement: "screening"/,'server verifies an authorized module seat');
  assert.match(serverLayout,/screeningActive=\{screeningActive\}/,'verified state reaches the shell');
  assert.doesNotMatch(serverLayout,/screeningActive=\{process\.env\.GARCILOGA_SCREENING_BACKGROUND/,'flag alone cannot reveal the module');
});
test('legacy simulator stays local-only and Mi plan uses the canonical MXN catalog',()=>{
 const c=src('app/teams/[organizationId]/mi-plan/proposed-quote.tsx');
 assert.match(c,/recommendPlan\(/);assert.match(c,/IVA \(16 %\)/);assert.match(c,/aria-live="polite"/);
 assert.doesNotMatch(c,/fetch\(|checkout|stripe|actions'|"use server"/i);
 const page=src('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(page,/pricing-360-v2\.json/);
 assert.match(page,/pricingCatalog\.plans\.map/);
 assert.doesNotMatch(page,/<ProposedQuote|quote\(/);
});
test('Ajustes narrows by plan only when the contract is verified',()=>{
 const p=src('app/ajustes/page.tsx');
 assert.match(p,/process\.env\.GARCILOGA_ADAPTIVE_NAV==='1'\?await readPlanLayoutContext/);
 assert.match(p,/planContext\?\.contract==='verified'\?catalogGroups\.map/);
 assert.match(p,/:catalogGroups;/);
});


test('plan comes from the DB catalog (PR #747): plan:<plan_name> sources, whole-company seats',()=>{
 const FUT='2999-01-01T00:00:00Z';
 const rows=[{entitlement_key:'time_tracking',seat_limit:0,valid_until:FUT,active:true,sources:['plan:workforce']},
  {entitlement_key:'time_off',seat_limit:0,valid_until:FUT,active:true,sources:['plan:workforce','stripe:evt']}];
 const c=planContextFromRows(rows,[],'u',false);
 assert.equal(c.plan,'workforce');assert.equal(c.seats.userHasSeat,true);
 assert.equal(planContextFromRows([{entitlement_key:'x',seat_limit:0,valid_until:FUT,active:true,sources:['plan:complete']}],[],'u',false).plan,'complete_360');
 assert.equal(planContextFromRows([{entitlement_key:'x',seat_limit:0,valid_until:FUT,active:true,sources:['plan:starter']}],[],'u',false).plan,null);
 assert.equal(planContextFromRows([{entitlement_key:'x',seat_limit:0,valid_until:'2000-01-01T00:00:00Z',active:true,sources:['plan:growth']}],[],'u',false).plan,null,'expired rows never decide the plan');
 assert.match(src('lib/plan-layout-server.ts'),/entitlement_key,seat_limit,valid_until,active,sources/);
});
test('Mi plan links the official business catalog without a duplicate checkout',()=>{
 const p=src('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(p,/href="\/planes#planes-empresariales"/);
 for(const f of ['lib/plan-360-checkout.ts','lib/plan-360-webhook.ts','app/api/garciloga-360/test-webhook/route.ts'])assert.ok(!fs.existsSync(f),'removed duplicate: '+f);
});
