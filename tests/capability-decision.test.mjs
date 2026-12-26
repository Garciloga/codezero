import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {featureById} from '../lib/feature-catalog.ts';
import {CONFIRMED_FEATURE_COMMERCIAL_LINKS} from '../lib/plan-capability-matrix.ts';
import {
 evaluateCapability,verifiedCapabilityHref,
 VERIFIED_CAPABILITY_RULES,CAPABILITY_CHECK_LABELS
} from '../lib/capability-decision.ts';

const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const licensed={entitlementGranted:true,role:'owner',roleVerified:true,employeeRegistered:true,runtimeReady:null};
const decide=(id,evidence=licensed)=>evaluateCapability(featureById(id),evidence);

test('only three already mapped Time Tracking actions can ever be verified',()=>{
 assert.equal(Object.keys(VERIFIED_CAPABILITY_RULES).length,3);
 assert.equal(CONFIRMED_FEATURE_COMMERCIAL_LINKS.length,3);
 for(const [id,rule] of Object.entries(VERIFIED_CAPABILITY_RULES)){
  assert.equal(rule.entitlementKey,'time_tracking');
  assert.equal(rule.runtimeFlag,null,'do not invent rollout flags');
  assert.equal(decide(id).state,'permission_verified');
  assert.ok(verifiedCapabilityHref(id,org)?.includes('empresa='+org));
 }
 assert.equal(decide('academy.courses.browse').state,'reconciliation_required');
 assert.equal(decide('talent.operations.track').state,'reconciliation_required');
 assert.equal(decide('workforce.timeoff.manage').state,'planned');
 assert.equal(Object.keys(CAPABILITY_CHECK_LABELS).length,16);
});

test('denies unverifiable licensing, role context and unassigned commercial rights',()=>{
 const id='workforce.timecards.review';
 assert.equal(decide(id,{...licensed,entitlementGranted:null}).state,'verification_unavailable');
 assert.equal(decide(id,{...licensed,roleVerified:false}).state,'verification_unavailable');
 assert.equal(decide(id,{...licensed,entitlementGranted:false}).state,'entitlement_required');
 assert.equal(decide(id,{...licensed,role:'learner'}).state,'role_required');
 assert.equal(decide(id,{...licensed,role:null}).state,'role_required');
 assert.equal(decide('workforce.schedule.configure',{...licensed,role:'manager'}).state,'permission_verified');
 assert.equal(decide('workforce.schedule.configure',{...licensed,role:'learner'}).state,'role_required');
 assert.equal(decide('workforce.schedule.configure',{...licensed,role:'admin'}).state,'permission_verified');
});

test('team leaders can view timesheets without their own personal employee punch record',()=>{
 const manager={...licensed,role:'manager',employeeRegistered:false};
 assert.equal(decide('workforce.timecards.review',manager).state,'permission_verified');
 assert.equal(decide('workforce.clockin.record',manager).state,'employee_required');
 assert.equal(decide('workforce.schedule.configure',manager).state,'permission_verified');
 assert.equal(decide('workforce.clockin.record',{...manager,employeeRegistered:true}).state,'permission_verified');
 assert.equal(decide('workforce.timecards.review',{...manager,entitlementGranted:false}).state,'entitlement_required');
});

test('no forged feature id or tenant can construct a trusted navigation link',()=>{
 assert.equal(verifiedCapabilityHref('workforce.timeoff.manage',org),null);
 assert.equal(verifiedCapabilityHref('admin.finance',org),null);
 assert.equal(verifiedCapabilityHref('workforce.clockin.record','../../another-org'),null);
 assert.equal(verifiedCapabilityHref('workforce.clockin.record',''),null);
 assert.equal(verifiedCapabilityHref('workforce.clockin.record',org),'/asistencia?empresa='+org);
 assert.equal(verifiedCapabilityHref('workforce.schedule.configure',org),'/asistencia/configuracion?empresa='+org);
});

test('RPC evidence uses the signed-in company context, not caller-supplied actor or admin Supabase',()=>{
 const code=file('lib/capability-decision-server.ts');
 assert.match(code,/ctx\.company\.id!==organizationId/);
 assert.match(code,/ctx\.supabase\.rpc\('has_module_access'/);
 assert.match(code,/ctx\.supabase\.rpc\('tt_my_context'/);
 assert.match(code,/p_entitlement:'time_tracking'/);
 assert.doesNotMatch(code,/createAdminSupabase|user_metadata|service_role|p_actor|insert\(|update\(/);
 const api=file('app/api/company-capabilities/route.ts');
 assert.match(api,/const ctx=await companyContext\(org\)/);
 assert.match(api,/if\(!ctx\)return Response\.json\(\{error:'NOT_FOUND'\}/);
 assert.match(api,/no-store/);
 assert.match(api,/companyCapabilityDecision\(ctx,org,featureId\)/);
 assert.doesNotMatch(api,/\.insert\(|\.update\(|\.upsert\(|checkout\(|p_actor/);
});

test('the existing Time Tracking runtime gate remains the source of truth',()=>{
 const original=file('lib/time-tracking/page-context.ts');
 assert.match(original,/supabase\.rpc\("has_module_access"/);
 assert.match(original,/supabase\.rpc\("tt_my_context"/);
 const view=file('app/teams/[organizationId]/capabilities/page.tsx');
 assert.match(view,/companyOperationalCapabilityContext\(ctx,org\)/);
 assert.match(view,/evaluateCapability\(feature,operational\)/);
 assert.match(view,/decision\.state==='permission_verified'/);
 assert.match(view,/verifiedCapabilityHref\(feature\.id,org\)/);
 assert.ok(!view.includes('createAdminSupabase'));
});
