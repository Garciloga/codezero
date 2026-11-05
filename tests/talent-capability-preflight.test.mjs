import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FEATURE_CATALOG,featureById} from '../lib/feature-catalog.ts';
import {CAPABILITY_CHECK_LABELS} from '../lib/capability-decision.ts';
import {LEGACY_CAPABILITY_RULES} from '../lib/legacy-capability-preflight.ts';
import {
 TALENT_CAPABILITY_RULES,evaluateTalentPrerequisites,talentCapabilityHref
} from '../lib/talent-capability-preflight.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const context={companyScopeVerified:true,onDemandEnabled:true,operationsEnabled:true,
 intelligenceEnabled:true,operationsAuthorized:true,intelligenceAuthorized:true};
const decision=(id,ctx=context)=>evaluateTalentPrerequisites(featureById(id),ctx);
const talentIds=['talent.services.browse','talent.on_demand.request','talent.operations.track','talent.intelligence.view'];

test('48 catalog entries are accounted for without commercial or Talent cross-grants',()=>{
 assert.equal(FEATURE_CATALOG.length,48);
 assert.equal(Object.keys(LEGACY_CAPABILITY_RULES).length,39);
 assert.equal(Object.keys(TALENT_CAPABILITY_RULES).length,4);
 assert.equal(Object.keys(CAPABILITY_CHECK_LABELS).length,16);
 assert.equal(new Set([...Object.keys(LEGACY_CAPABILITY_RULES),...Object.keys(TALENT_CAPABILITY_RULES)]).size,43);
 for(const id of talentIds){
  const f=featureById(id);
  assert.ok(f,id);
  assert.equal(f.billingOwner,'talent_legacy',id);
  assert.equal(f.entitlementKey,null,id);
  assert.equal(f.stage,'route_mapped',id);
  assert.equal(decision(id).source,'existing_route_preflight',id);
  assert.equal(decision(id).dependenciesVerified,true,id);
  assert.equal(decision(id).entitlementKey,null,id);
 }
 assert.equal(decision('workforce.clockin.record'),null);
 assert.equal(decision('workforce.timeoff.manage'),null);
 assert.equal(decision('growth.opportunities.view'),null);
});

test('Talent plan catalog and On Demand are service entry points, not entitlements',()=>{
 assert.equal(featureById('talent.services.browse').routePattern,'/talent/planes');
 assert.equal(talentCapabilityHref('talent.services.browse',org),'/talent/planes');
 assert.equal(talentCapabilityHref('talent.on_demand.request',org),'/talent/on-demand');
 assert.equal(decision('talent.services.browse').state,'talent_service_entry');
 assert.equal(decision('talent.on_demand.request').state,'talent_service_entry');
 assert.equal(decision('talent.services.browse',{...context,onDemandEnabled:false}).state,'talent_service_entry');
 assert.equal(decision('talent.on_demand.request',{...context,onDemandEnabled:false}).state,'feature_disabled');
 assert.equal(decision('talent.services.browse',{...context,companyScopeVerified:false}).state,'verification_unavailable');
 assert.equal(decision('talent.on_demand.request',{...context,companyScopeVerified:false}).state,'verification_unavailable');
 const onDemand=read('app/talent/on-demand/page.tsx');
 assert.match(onDemand,/TALENT_ON_DEMAND_ENABLED/);
 assert.match(onDemand,/No somos una bolsa de trabajo/);
 const portal=read('app/talent/on-demand/portal/page.tsx');
 assert.match(portal,/user\?\.email_confirmed_at/);
 const backend=read('app/api/talent/on-demand/route.ts');
 assert.match(backend,/CONTACT_EMAIL_MUST_MATCH_VERIFIED_ACCOUNT/);
 assert.match(backend,/CONSENT_REQUIRED/);
 assert.match(backend,/existing\.data\.authorized_to_contract/);
 assert.match(backend,/visibleOdProfiles/);
 assert.match(read('app/talent/planes/page.tsx'),/liveBillingEnabled\(\)/);
});

test('Talent operations must pass original module flag and vacancies.read role permission',()=>{
 const id='talent.operations.track';
 assert.equal(talentCapabilityHref(id,org),'/talent/operaciones/'+org);
 assert.equal(decision(id).state,'legacy_prerequisites_verified');
 assert.equal(decision(id,{...context,operationsEnabled:false}).state,'feature_disabled');
 assert.equal(decision(id,{...context,operationsAuthorized:false}).state,'talent_access_required');
 assert.equal(decision(id,{...context,operationsAuthorized:null}).state,'verification_unavailable');
 assert.equal(decision(id,{...context,companyScopeVerified:false}).state,'verification_unavailable');
 assert.match(read('app/talent/operaciones/[organizationId]/page.tsx'),/requireTalent\(organizationId,'vacancies.read','talent.pipeline'\)/);
 assert.match(read('lib/talent/operations/workspace.ts'),/authorize:\(org,write\)=>requireTalent\(org,write\?'vacancies.write':'vacancies.read','talent.pipeline'\)/);
});

test('Talent intelligence requires owner, exact org opt-in, and billing.read Talent permission',()=>{
 const id='talent.intelligence.view';
 assert.equal(talentCapabilityHref(id,org),'/talent/inteligencia');
 assert.equal(decision(id).state,'legacy_prerequisites_verified');
 assert.equal(decision(id,{...context,intelligenceEnabled:false}).state,'feature_disabled');
 assert.equal(decision(id,{...context,intelligenceAuthorized:false}).state,'talent_access_required');
 assert.equal(decision(id,{...context,intelligenceAuthorized:null}).state,'verification_unavailable');
 const backend=read('lib/talent/intelligence/server.ts');
 assert.match(backend,/requireTalent\(org, "billing.read", "talent.intelligence"\)/);
 assert.match(backend,/ctx\.role !== "owner"/);
 assert.match(backend,/f\.flag === "talent.intelligence" && f\.enabled/);
 const endpoint=read('app/api/talent/intelligence/route.ts');
 assert.match(endpoint,/intelligenceDependencies\(\)/);
 const handler=read('lib/talent/intelligence/http.ts');
 assert.match(handler,/await deps\.authorize\(organizationId\)/);
 assert.match(handler,/await deps\.client\(scope\)/);
});

test('Talent preflight reuses backend auth, never actor supplied by request or another organization',()=>{
 const src=read('lib/talent-capability-preflight-server.ts');
 assert.match(src,/ctx\.company\.id===organizationId/);
 assert.match(src,/ctx\.profile\.status==='active'/);
 assert.match(src,/requireTalent\(organizationId,'vacancies.read','talent.pipeline'\)/);
 assert.match(src,/requireTalent\(organizationId,'billing.read','talent.intelligence'\)/);
 assert.match(src,/actor\.organizationId!==organizationId\|\|actor\.userId!==ctx\.user\.id/);
 assert.match(src,/actor\.role==='owner'&&actor\.flags\.some/);
 assert.match(src,/error instanceof TalentError/);
 assert.doesNotMatch(src,/createAdminSupabase|user_metadata|\.insert\(|\.upsert\(|\.update\(|stripe\./);
 const preflight=read('lib/talent-capability-preflight.ts');
 assert.match(preflight,/feature\.billingOwner!=='talent_legacy'/);
 for(const id of talentIds){
  assert.equal(talentCapabilityHref(id,'../../another-tenant'),null);
  assert.equal(talentCapabilityHref(id,'wrong-uuid'),null);
 }
});

test('Catalog and readonly API never turn Talent service entry into paid license or client record',()=>{
 const ui=read('app/teams/[organizationId]/capabilities/page.tsx');
 assert.match(ui,/evaluateTalentPrerequisites\(feature,talent\)/);
 assert.match(ui,/talentCapabilityHref\(feature\.id,org\)/);
 assert.match(ui,/Consultar servicio Talent/);
 const server=read('lib/capability-decision-server.ts');
 assert.match(server,/companyTalentCapabilityDecision\(ctx,organizationId,featureId\)/);
 const api=read('app/api/company-capabilities/route.ts');
 assert.match(api,/verified:decision\.state==='permission_verified'/);
 assert.match(api,/routePreflight:decision\.state==='legacy_prerequisites_verified'/);
 assert.match(api,/serviceEntry:decision\.state==='talent_service_entry'/);
 assert.match(api,/purchasePath:decision\.state==='purchase_path_available'/);
 assert.match(api,/no-store/);
 assert.doesNotMatch(api,/candidateIds|clientId|stripe|subscription\.id|createAdminSupabase/);
});
