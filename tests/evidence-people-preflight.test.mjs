import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FEATURE_CATALOG,featureById} from '../lib/feature-catalog.ts';
import {CAPABILITY_CHECK_LABELS} from '../lib/capability-decision.ts';
import {LEGACY_CAPABILITY_RULES,evaluateLegacyPrerequisites,legacyCapabilityHref} from '../lib/legacy-capability-preflight.ts';

const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const flags={courseAssignments:true,playbooks:true,growthAdvanced:true,toolLabs:true,
 prisma:true,prismaExperience:true,prismaConversation:true,prismaAcademy:true,
 workspace:true,roleTraining:true,workshops:true,performanceReviews:true,opportunities:true};
const actor={authenticatedActive:true,organizationMember:true,organizationRole:'owner',
 personalPrismaAccess:true,employeeAudience:true,enterpriseContract:true,emailConfirmed:true,mentoringStorageReady:true,
 verifiedModules:{performance_reviews:true},flags};
const result=(id,context=actor)=>evaluateLegacyPrerequisites(featureById(id),context);
const NEXT_IDS=[
 'skills.projectproof.personal','skills.projectproof.team','skills.certificates.view',
 'skills.credentials.internal','skills.evidence.team',
 'people.onboarding.personal','people.onboarding.manage','people.messages.open'
];

test('8 incremental prerequisite rules remain informational; no invented product entitlement',()=>{
 assert.equal(Object.keys(LEGACY_CAPABILITY_RULES).length,39);
 assert.equal(FEATURE_CATALOG.length,48);
 assert.equal(Object.keys(CAPABILITY_CHECK_LABELS).length,16);
 for(const id of NEXT_IDS){
  const f=featureById(id);
  assert.ok(f,id);
  assert.equal(f.stage,'route_mapped');
  assert.equal(f.entitlementKey,null,id);
  assert.equal(result(id)?.state,'legacy_prerequisites_verified',id);
  assert.equal(result(id)?.source,'existing_route_preflight',id);
  assert.ok(legacyCapabilityHref(id,org)?.startsWith('/'),id);
 }
 assert.equal(result('talent.operations.track'),null);
});

test('personal proof, emitted certificates and internal company credentials are distinct',()=>{
 assert.equal(legacyCapabilityHref('skills.projectproof.personal',org),'/project-proof');
 assert.equal(legacyCapabilityHref('skills.projectproof.team',org),'/teams/'+org+'/project-proof');
 assert.equal(legacyCapabilityHref('skills.certificates.view',org),'/certificates');
 assert.equal(legacyCapabilityHref('skills.credentials.internal',org),'/teams/'+org+'/credentials');
 assert.equal(legacyCapabilityHref('skills.evidence.team',org),'/teams/'+org+'/evidence');
 assert.equal(legacyCapabilityHref('skills.projectproof.team','bad/org'),null);
 assert.equal(result('skills.projectproof.team').dependenciesVerified,true);
 assert.equal(result('skills.credentials.internal',{...actor,flags:{...flags,workspace:false}}).state,'feature_disabled');
 assert.equal(result('skills.certificates.view',{...actor,flags:{...flags,workspace:null}}).state,'verification_unavailable');
 assert.equal(result('skills.projectproof.personal',{...actor,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 assert.equal(result('skills.projectproof.team',{...actor,organizationRole:'learner'}).state,'role_required');
 assert.equal(result('skills.evidence.team',{...actor,organizationRole:'learner'}).state,'role_required');
 assert.match(file('app/teams/[organizationId]/project-proof/page.tsx'),/organizationView\(org,\['owner','admin','manager','supervisor'\]\)/);
 assert.match(file('app/teams/[organizationId]/evidence/page.tsx'),/loadCompetencyMatrix\(org\)/);
});

test('personal onboarding requires employee rather than partner, team onboarding retains manager role preflight',()=>{
 assert.equal(legacyCapabilityHref('people.onboarding.personal',org),'/teams/'+org+'/my-onboarding');
 assert.equal(legacyCapabilityHref('people.onboarding.manage',org),'/teams/'+org+'/onboarding');
 assert.equal(result('people.onboarding.personal',{...actor,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 assert.equal(result('people.onboarding.personal',{...actor,employeeAudience:false}).state,'audience_required');
 assert.equal(result('people.onboarding.personal',{...actor,employeeAudience:null}).state,'verification_unavailable');
 assert.equal(result('people.onboarding.personal',{...actor,flags:{...flags,toolLabs:false}}).state,'feature_disabled');
 assert.equal(result('people.onboarding.manage',{...actor,organizationRole:'learner'}).state,'role_required');
 assert.equal(result('people.onboarding.manage',{...actor,organizationRole:'supervisor'}).state,'legacy_prerequisites_verified');
 assert.match(file('app/teams/[organizationId]/my-onboarding/page.tsx'),/member\.data\.member_kind==='partner'/);
 assert.match(file('app/teams/[organizationId]/onboarding/page.tsx'),/onboarding_state_v2/);
});

test('Enterprise messages cannot be inferred from membership, regular plan or unknown server result',()=>{
 const id='people.messages.open';
 assert.equal(legacyCapabilityHref(id,org),'/teams/'+org+'/messages');
 assert.equal(result(id,{...actor,enterpriseContract:true}).state,'legacy_prerequisites_verified');
 assert.equal(result(id,{...actor,enterpriseContract:false}).state,'contract_required');
 assert.equal(result(id,{...actor,enterpriseContract:null}).state,'verification_unavailable');
 assert.equal(result(id,{...actor,organizationRole:'learner',enterpriseContract:true}).state,'legacy_prerequisites_verified');
 assert.equal(result(id,{...actor,organizationMember:false,enterpriseContract:true}).state,'verification_unavailable');
 // Contract status alone never authorizes a particular message channel or sending.
 const page=file('app/teams/[organizationId]/messages/page.tsx');
 assert.match(page,/company_learning_plan/);
 assert.match(page,/plan!=='enterprise'/);
 assert.match(page,/organization_team_grants/);
 assert.match(page,/organization_team_members/);
 assert.match(page,/canPost=/);
});

test('Enterprise plan check runs only behind the verified company context on trusted server',()=>{
 const helper=file('lib/enterprise-contract-preflight-server.ts');
 assert.match(helper,/ctx\.company\.id!==organizationId/);
 assert.match(helper,/ctx\.profile\.status!=='active'/);
 assert.match(helper,/createAdminSupabase\(\)\.rpc\('company_learning_plan'/);
 assert.match(helper,/p_actor:ctx\.user\.id,p_org:organizationId/);
 assert.match(helper,/result\.data==='enterprise'/);
 assert.match(helper,/ctx\.supabase\.from\('organization_messages'\)/);
 assert.match(helper,/if\(storage\.error\|\|result\.error/);
 assert.match(helper,/\.eq\('organization_id',organizationId\)\.limit\(1\)/);
 assert.doesNotMatch(helper,/user_metadata|\.insert\(|\.upsert\(|\.update\(|\.delete\(|stripe\./);
 const context=file('lib/legacy-capability-preflight-server.ts');
 assert.match(context,/includeMessaging\?enterpriseMessagingContractPreflight\(ctx,organizationId\)/);
 assert.match(context,/\.eq\('organization_id',organizationId\)\.eq\('user_id',ctx\.user\.id\)/);
 assert.match(context,/featureId==='people\.messages\.open'/);
 assert.match(context,/LEGACY_CAPABILITY_RULES\[featureId\]\.audience==='employee'/);
 assert.match(context,/workspace:workspaceEnabled\(\)/);
});

test('the new preflight never changes endpoint authorization or promise of verified billing',()=>{
 const endpoint=file('app/api/company-capabilities/route.ts');
 assert.match(endpoint,/routePreflight:decision\.state==='legacy_prerequisites_verified'/);
 assert.match(endpoint,/verified:decision\.state==='permission_verified'/);
 assert.match(endpoint,/no-store/);
 const server=file('lib/capability-decision-server.ts');
 assert.match(server,/companyLegacyCapabilityDecision/);
 const page=file('app/teams/[organizationId]/capabilities/page.tsx');
 assert.match(page,/\['legacy_prerequisites_verified','purchase_path_available'\]/);
 assert.match(page,/legacyCapabilityHref\(feature\.id,org\)/);
 assert.match(page,/legacyCapabilityHref/);
 assert.doesNotMatch(page,/createAdminSupabase|checkout\(|\.insert\(|\.update\(/);
});
