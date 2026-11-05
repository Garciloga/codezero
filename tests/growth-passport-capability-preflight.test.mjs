import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FEATURE_CATALOG,featureById} from '../lib/feature-catalog.ts';
import {CAPABILITY_CHECK_LABELS} from '../lib/capability-decision.ts';
import {LEGACY_CAPABILITY_RULES,evaluateLegacyPrerequisites,legacyCapabilityHref} from '../lib/legacy-capability-preflight.ts';

const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const flags={courseAssignments:true,playbooks:true,growthAdvanced:true,toolLabs:true,
 workspace:true,roleTraining:true,workshops:true,performanceReviews:true,
 opportunities:true,prisma:true,prismaExperience:true,prismaConversation:true,prismaAcademy:true};
const verified={authenticatedActive:true,organizationMember:true,organizationRole:'owner',
 personalPrismaAccess:true,employeeAudience:true,enterpriseContract:true,emailConfirmed:true,mentoringStorageReady:true,
 verifiedModules:{performance_reviews:true},flags};
const check=(id,ctx=verified)=>evaluateLegacyPrerequisites(featureById(id),ctx);
const growth=[
 'skills.passport.view','growth.plan90.view','growth.plan90.team',
 'growth.mobility.view','growth.mentoring.personal','growth.mentoring.team','growth.opportunities.view'
];

test('phase 8 completes 7 Growth and Passport prerequisites without inventing licenses',()=>{
 assert.equal(FEATURE_CATALOG.length,48);
 assert.equal(Object.keys(LEGACY_CAPABILITY_RULES).length,39);
 assert.equal(Object.keys(CAPABILITY_CHECK_LABELS).length,14);
 for(const id of growth){
  const f=featureById(id);
  assert.ok(f,id);
  assert.equal(f.stage,'route_mapped',id);
  assert.equal(f.entitlementKey,null,'personal purchase never becomes a company license: '+id);
  assert.equal(check(id).dependenciesVerified,true,id);
  assert.equal(check(id).source,'existing_route_preflight',id);
  assert.equal(check(id).state,id==='growth.opportunities.view'?'purchase_path_available':'legacy_prerequisites_verified',id);
  assert.ok(legacyCapabilityHref(id,org)?.startsWith('/'),id);
 }
 assert.equal(check('talent.services.browse'),null,'Talent contract remains separate');
 assert.equal(check('workforce.documents.manage'),null,'planned feature is not activated');
});

test('passport reflects personal evidence without a paid or enterprise permission inference',()=>{
 assert.equal(legacyCapabilityHref('skills.passport.view',org),'/pasaporte');
 assert.equal(check('skills.passport.view',{...verified,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 assert.equal(check('skills.passport.view',{...verified,flags:{...flags,roleTraining:false}}).state,'legacy_prerequisites_verified');
 const page=file('app/pasaporte/page.tsx');
 assert.match(page,/accountNavigation\(\)/);
 assert.match(page,/account\.profile\?\.status!=='active'/);
 assert.match(page,/\.eq\('user_id',account\.user\.id\)/);
 assert.match(page,/roleTrainingEnabled\(\)\?await trainingPerson/);
 assert.match(page,/skillproofLinksEnabled\(\)/);
});

test('GrowthPlan personal and management view keep evidence and team checks distinct',()=>{
 assert.equal(legacyCapabilityHref('growth.plan90.view',org),'/plan-90');
 assert.equal(legacyCapabilityHref('growth.plan90.team',org),'/teams/'+org+'/growth-plan');
 assert.equal(check('growth.plan90.view',{...verified,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 assert.equal(check('growth.plan90.team',{...verified,organizationRole:'learner'}).state,'role_required');
 assert.equal(check('growth.plan90.team',{...verified,organizationRole:'supervisor'}).state,'legacy_prerequisites_verified');
 assert.equal(check('growth.plan90.team',{...verified,flags:{...flags,roleTraining:false}}).state,'feature_disabled');
 assert.equal(check('growth.plan90.team').dependenciesVerified,true);
 assert.match(file('app/teams/[organizationId]/growth-plan/page.tsx'),/trainingPlanContext\(org\)/);
 assert.match(file('app/teams/[organizationId]/growth-plan/page.tsx'),/manager\.people\.some\(p=>p\.user_id===q\.target\)/);
 assert.match(file('app/plan-90/page.tsx'),/roleTrainingEnabled\(\)/);
});

test('mobility reads authorized personal career evidence; advanced private targets keep their own guard',()=>{
 assert.equal(legacyCapabilityHref('growth.mobility.view',org),'/growth/mobility');
 assert.equal(check('growth.mobility.view',{...verified,flags:{...flags,roleTraining:false}}).state,'feature_disabled');
 assert.equal(check('growth.mobility.view',{...verified,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 const page=file('app/growth/mobility/page.tsx');
 assert.match(page,/roleTrainingEnabled\(\)/);
 assert.match(page,/trainingPerson\(account\.user\.id,org\)/);
 assert.match(page,/member_kind!=='partner'/);
 assert.match(page,/growthAdvancedEnabled\(\)/);
});

test('mentoring individual requires confirmed email, team mentoring relies on mutual consent at destination',()=>{
 assert.equal(legacyCapabilityHref('growth.mentoring.personal',org),'/mentoring');
 assert.equal(legacyCapabilityHref('growth.mentoring.team',org),'/teams/'+org+'/mentor-match');
 assert.equal(check('growth.mentoring.personal',{...verified,emailConfirmed:false}).state,'email_confirmation_required');
 assert.equal(check('growth.mentoring.personal',{...verified,emailConfirmed:null}).state,'verification_unavailable');
 assert.equal(check('growth.mentoring.personal',{...verified,mentoringStorageReady:null}).state,'verification_unavailable');
 assert.equal(check('growth.mentoring.personal',{...verified,flags:{...flags,workspace:false}}).state,'feature_disabled');
 assert.equal(check('growth.mentoring.team',{...verified,flags:{...flags,growthAdvanced:false}}).state,'feature_disabled');
 assert.equal(check('growth.mentoring.team',{...verified,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 const social=file('lib/social-server.ts');
 assert.match(social,/!session\.user\.email_confirmed_at/);
 const mentor=file('app/teams/[organizationId]/mentor-match/page.tsx');
 assert.match(mentor,/growthAdvancedEnabled\(\)/);
 assert.match(mentor,/suite_mentor_preferences/);
 assert.match(mentor,/my_colleagues/);
 assert.match(mentor,/name="consent"/);
 const own=file('app/mentoring/page.tsx');
 assert.match(own,/socialSession\(\)/);
 assert.match(own,/Solicitar una sesión no genera un cobro/);
});

test('Opportunities remains a separate paid path, including when no personal subscription is present',()=>{
 const id='growth.opportunities.view';
 assert.equal(LEGACY_CAPABILITY_RULES[id].commercialEntry,'personal_opportunities');
 assert.deepEqual(LEGACY_CAPABILITY_RULES[id].requiredFlags,['workspace']);
 assert.equal(legacyCapabilityHref(id,org),'/oportunidades');
 assert.equal(check(id).state,'purchase_path_available');
 assert.equal(check(id,{...verified,organizationRole:'learner'}).state,'purchase_path_available');
 assert.equal(check(id,{...verified,flags:{...flags,opportunities:false}}).state,'feature_disabled');
 assert.equal(check(id,{...verified,flags:{...flags,workspace:false}}).state,'feature_disabled');
 assert.equal(check(id,{...verified,flags:{...flags,workspace:null}}).state,'verification_unavailable');
 assert.equal(check(id,{...verified,organizationMember:false}).state,'verification_unavailable');
 const page=file('app/oportunidades/page.tsx');
 assert.match(page,/hasOpportunitiesAccess\(session\)/);
 assert.match(page,/OpportunityPurchase/);
 assert.match(page,/opportunitiesEnabled\(\)/);
 const server=file('lib/opportunities-server.ts');
 assert.match(server,/account_addons/);
 assert.match(server,/paid_until/);
 assert.match(file('lib/plan-capability-matrix.ts'),/legacy:opportunities-v1/);
 const api=file('app/api/company-capabilities/route.ts');
 assert.match(api,/verified:decision\.state==='permission_verified'/);
 assert.match(api,/routePreflight:decision\.state==='legacy_prerequisites_verified'/);
 assert.match(api,/purchasePath:decision\.state==='purchase_path_available'/);
 const catalog=file('app/teams/[organizationId]/capabilities/page.tsx');
 assert.match(catalog,/Consultar acceso o contratación/);
 assert.match(catalog,/purchase_path_available/);
});

test('server flags come from authenticated session; no data writes or open redirects',()=>{
 const src=file('lib/legacy-capability-preflight-server.ts');
 assert.match(src,/ctx\.company\.id!==organizationId/);
 assert.match(src,/ctx\.user\.email_confirmed_at/);
 assert.match(src,/opportunities:opportunitiesEnabled\(\)/);
 assert.match(src,/personalMentoringStoragePreflight\(ctx,organizationId\)/);
 const schema=file('lib/mentoring-storage-preflight-server.ts');
 assert.match(schema,/mentoring_profiles/);
 assert.match(schema,/mentoring_slots/);
 assert.match(schema,/mentoring_requests/);
 assert.match(schema,/\.select\('id',\{head:true\}\)/);
 assert.doesNotMatch(schema,/\.insert\(|\.update\(|\.upsert\(/);
 assert.match(src,/roleTraining:roleTrainingEnabled\(\)/);
 assert.doesNotMatch(src,/user_metadata|createAdminSupabase|\.insert\(|\.update\(|\.upsert\(/);
 const pure=file('lib/legacy-capability-preflight.ts');
 assert.match(pure,/rule\.requiresConfirmedEmail/);
 assert.match(pure,/rule\.commercialEntry==='personal_opportunities'/);
 for(const id of growth){
  assert.equal(legacyCapabilityHref(id,'../../internal'),null,id);
  assert.equal(legacyCapabilityHref(id,'not-a-uuid'),null,id);
 }
 assert.equal(legacyCapabilityHref('growth.opportunities.view',org),'/oportunidades');
});
