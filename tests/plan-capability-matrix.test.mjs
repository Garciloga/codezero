import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COMMERCIAL_CATALOG,catalogItem} from '../lib/commercial-catalog.ts';
import {FEATURE_CATALOG} from '../lib/feature-catalog.ts';
import {navigationForWorkspace} from '../lib/navigation-workspaces.ts';
import {suiteForHref} from '../lib/suite-navigation.ts';
import {
 PLAN_ORDER,PLAN_CELL_LABELS,catalogPlanCell,
 CONFIRMED_FEATURE_COMMERCIAL_LINKS,featureCommercialStatus,featureCommercialLink,
 matrixAudit,verifyCompanyPlan,COMMERCIAL_MATRIX_ROWS
} from '../lib/plan-capability-matrix.ts';

const load=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';

test('matrix is derived from existing catalog with no duplicate or manufactured SKU',()=>{
 assert.deepEqual(PLAN_ORDER,['free','starter','pro','enterprise']);
 assert.equal(new Set(COMMERCIAL_MATRIX_ROWS.map(x=>x.key)).size,COMMERCIAL_MATRIX_ROWS.length);
 assert.deepEqual(COMMERCIAL_MATRIX_ROWS,COMMERCIAL_CATALOG.filter(x=>x.kind!=='base'));
 assert.ok(!COMMERCIAL_MATRIX_ROWS.some(x=>x.key.startsWith('plan_')));
 assert.equal(Object.keys(PLAN_CELL_LABELS).length,7);
});

test('no implied Pro entitlement until readiness, quote only under existing server controls',()=>{
 const tutor=catalogItem('ai_tutor');
 assert.ok(tutor);
 assert.equal(catalogPlanCell(tutor,'pro',{},false),'declared_pending_readiness');
 assert.equal(catalogPlanCell(tutor,'pro',{tutor:true},false),'declared_inclusion');
 assert.equal(catalogPlanCell(tutor,'starter',{tutor:true},false),'not_declared');
 assert.equal(catalogPlanCell(tutor,'starter',{tutor:true},true),'eligible_for_quote');
 assert.equal(catalogPlanCell(tutor,'free',{tutor:true},true),'not_declared');
 assert.equal(catalogPlanCell(tutor,'enterprise',{tutor:true},true),'contract_review');
 assert.equal(catalogPlanCell(catalogItem('plan_pro'),'pro',{tutor:true},true),'base');
 assert.equal(catalogPlanCell(catalogItem('plan_pro'),'starter',{tutor:true},true),'not_declared');
});

test('separate Talent and opportunities contracts never inherit base plan inclusion',()=>{
 for(const key of ['talent_desk','talent_growth','opportunities']){
  const item=catalogItem(key); assert.ok(item,key);
  for(const plan of PLAN_ORDER)assert.equal(catalogPlanCell(item,plan,{},true),'separate_billing',key+':'+plan);
 }
 const time=catalogItem('time_tracking');
 assert.ok(time);
 assert.equal(time.priceCents,null);
 assert.equal(time.sellable,false);
 assert.equal(catalogPlanCell(time,'enterprise',{},true),'contract_review');
 assert.equal(catalogPlanCell(time,'starter',{},true),'not_declared');
});

test('strict feature-to-commercial linkage never invents membership or entitlement',()=>{
 const summary=matrixAudit();
 assert.equal(summary.capabilities,FEATURE_CATALOG.length);
 assert.equal(summary.exactLinks,3);
 assert.equal(summary.planned,2);
 assert.equal(summary.pendingReconciliation+summary.planned+summary.exactLinks,FEATURE_CATALOG.length);
 assert.equal(summary.catalogItems,COMMERCIAL_CATALOG.length);
 assert.equal(CONFIRMED_FEATURE_COMMERCIAL_LINKS.length,3);
 for(const link of CONFIRMED_FEATURE_COMMERCIAL_LINKS){
  assert.equal(featureCommercialLink(link.featureId)?.commercialKey,'time_tracking');
  assert.equal(catalogItem(link.commercialKey)?.entitlements.includes(link.entitlementKey),true);
 }
 assert.equal(featureCommercialStatus({id:'workforce.timeoff.manage',stage:'planned'}),'planned');
 assert.equal(featureCommercialStatus({id:'academy.positions.learn',stage:'route_mapped'}),'reconciliation_required');
 assert.equal(featureCommercialLink('academy.positions.learn'),null);
});

test('company plan is unknown unless a valid RLS-visible contract is verified',()=>{
 const valid={plan_name:'pro',active:true,valid_until:'2090-01-01T00:00:00Z',seat_limit:14};
 const empty={plan:null,status:'unverified',seatLimit:null};
 assert.deepEqual(verifyCompanyPlan(null,false),empty);
 assert.deepEqual(verifyCompanyPlan(valid,false),empty);
 assert.deepEqual(verifyCompanyPlan(valid,true).plan,'pro');
 assert.equal(verifyCompanyPlan({...valid,plan_name:'outside_of_catalog'},true).status,'unverified');
 assert.equal(verifyCompanyPlan({...valid,valid_until:'2020-01-01T00:00:00Z'},true).status,'expired');
 assert.equal(verifyCompanyPlan({...valid,active:false},true).status,'expired');
 assert.equal(verifyCompanyPlan({...valid,valid_until:null},true).status,'expired');
});

test('company plan: full matrix for owner/admin, read-only view for members, never checkout mutations',()=>{
 const page=load('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(page,/companyContext\(org\)/);
 assert.match(page,/if\(!ctx\)notFound\(\)/);
 // Criterion 4 (Bloque 1): collaborators get a read-only view, returned before any contract read.
 const memberGate=page.indexOf('if(!ctx.manager)return <MemberPlanView');
 assert.ok(memberGate>0&&memberGate<page.indexOf("from('organization_contracts')"));
 assert.match(page,/ctx\.supabase\.from\('organization_contracts'\)/);
 assert.match(page,/\.eq\('organization_id',org\)/);
 assert.match(page,/verifyCompanyPlan\(/);
 assert.match(page,/isPlatformInternalOrganization\(org\)/);
 assert.match(page,/serverReadiness\(\)/);
 assert.doesNotMatch(page,/createAdminSupabase|stripe\.|checkout\(|\.insert\(|\.upsert\(|\.update\(|service_role/);
 assert.equal(suiteForHref('/teams/'+org+'/mi-plan'),'account');
 const config={organizationId:org,role:'owner',operatorRole:null,canViewTeams:true,
  courses:true,workshops:true,courseAssignments:true,playbooks:true,league:true,ecosystem:true,
  roleTraining:true,prisma:true,prismaExperience:true,prismaAcademy:true,advanced:true};
 const owner=navigationForWorkspace(config,'company').flatMap(g=>g.items.map(i=>i[1]));
 assert.equal(owner.filter(x=>x==='/teams/'+org+'/mi-plan').length,1);
 assert.deepEqual(navigationForWorkspace({...config,role:'learner'},'company'),[]);
});

test('comparison table is accessible at small widths and has no invented totals',()=>{
 const css=load('app/teams/[organizationId]/mi-plan/mi-plan.module.css');
 const page=load('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(css,/overflow-x:auto/);
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(css,/forced-colors:active/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(page,/role="region" tabIndex=\{0\}/);
 assert.match(page,/<caption>Declaraciones comerciales/);
 assert.match(page,/PLAN_ORDER\.map/);
 assert.match(page,/key=\{it\.key\}/);
 assert.match(page,/href=\{'\/teams\/'\+org\+'\/capabilities'\}/);
 assert.doesNotMatch(page,/\$249|\$699|unit_amount|USD|\bpriceId\b/);
});
