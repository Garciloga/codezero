import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {featureById,FEATURE_CATALOG} from '../lib/feature-catalog.ts';
import {LEGACY_CAPABILITY_RULES,evaluateLegacyPrerequisites,legacyCapabilityHref} from '../lib/legacy-capability-preflight.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const flags={courseAssignments:true,playbooks:true,growthAdvanced:true,toolLabs:true,workspace:true,
 prisma:true,prismaExperience:true,prismaConversation:true,prismaAcademy:true,
 roleTraining:true,workshops:true,performanceReviews:true,opportunities:true};
const valid={authenticatedActive:true,organizationMember:true,organizationRole:'owner',
 personalPrismaAccess:true,employeeAudience:true,enterpriseContract:true,emailConfirmed:true,mentoringStorageReady:true,
 verifiedModules:{performance_reviews:true},flags};
const check=(id,context=valid)=>evaluateLegacyPrerequisites(featureById(id),context);
const added=[
 'academy.positions.learn','academy.practice.start','academy.workshops.join',
 'academy.campaigns.manage','prisma.evidence.review','people.performance.review',
 'intelligence.analytics.open','intelligence.learning_roi.view','intelligence.talent_radar.view',
 'intelligence.readiness.view','intelligence.succession.view','intelligence.monthly.view'
];

test('phase 7 maps exactly 12 additional existing routes without invented commercial entitlements',()=>{
 assert.equal(FEATURE_CATALOG.length,48);
 assert.equal(Object.keys(LEGACY_CAPABILITY_RULES).length,39);
 assert.equal(new Set(Object.keys(LEGACY_CAPABILITY_RULES)).size,39);
 for(const id of added){
  const item=featureById(id);
  assert.ok(item,'missing feature '+id);
  assert.equal(item.stage,'route_mapped',id);
  assert.equal(item.entitlementKey,null,'no commercial catalog mapping inferred: '+id);
  assert.equal(check(id)?.state,'legacy_prerequisites_verified',id);
  assert.equal(check(id)?.source,'existing_route_preflight',id);
  assert.equal(check(id)?.dependenciesVerified,true,id);
  assert.ok(legacyCapabilityHref(id,org)?.startsWith('/'),id);
 }
 assert.equal(check('workforce.timeoff.manage'),null,'planned routes must not be opened');
 assert.equal(check('talent.operations.track'),null,'Talent has independent consent and billing');
});

test('advanced learning and training campaigns honor existing release gates and manager scope',()=>{
 assert.equal(legacyCapabilityHref('academy.positions.learn',org),'/role-training');
 assert.equal(legacyCapabilityHref('academy.practice.start',org),'/practicar');
 assert.equal(legacyCapabilityHref('academy.workshops.join',org),'/workshops');
 assert.equal(legacyCapabilityHref('academy.campaigns.manage',org),'/teams/'+org+'/training-campaigns');
 assert.equal(check('academy.positions.learn',{...valid,flags:{...flags,roleTraining:false}}).state,'feature_disabled');
 assert.equal(check('academy.workshops.join',{...valid,flags:{...flags,workshops:false}}).state,'feature_disabled');
 assert.equal(check('academy.campaigns.manage',{...valid,flags:{...flags,courseAssignments:false}}).state,'feature_disabled');
 assert.equal(check('academy.campaigns.manage',{...valid,organizationRole:'learner'}).state,'role_required');
 assert.equal(check('academy.campaigns.manage',{...valid,organizationRole:'manager'}).state,'legacy_prerequisites_verified');
 assert.equal(check('academy.campaigns.manage').dependenciesVerified,true);
 const page=read('app/teams/[organizationId]/training-campaigns/page.tsx');
 assert.match(page,/courseAssignmentsEnabled\(\)/);
 assert.match(page,/courseAssignmentContext\(org\)/);
 // Advanced functionality is optional on this route, not a global campaign grant.
 assert.match(page,/const advanced=growthAdvancedEnabled\(\)/);
});

test('Prisma evidence preflight requires real personal Prisma session and academy release',()=>{
 const id='prisma.evidence.review';
 assert.equal(legacyCapabilityHref(id,org),'/detroid/academia');
 assert.equal(check(id,{...valid,personalPrismaAccess:false}).state,'personal_access_required');
 assert.equal(check(id,{...valid,personalPrismaAccess:null}).state,'verification_unavailable');
 assert.equal(check(id,{...valid,flags:{...flags,prismaAcademy:false}}).state,'feature_disabled');
 assert.equal(check(id,{...valid,flags:{...flags,prisma:false}}).state,'verification_unavailable');
 const page=read('app/detroid/academia/page.tsx');
 assert.match(page,/prismaAcademyEnabled\(\)/);
 assert.match(page,/personalPrismaLearning\(\)/);
});

test('performance reviews use existing has_module_access module entitlement; no role or plan inference',()=>{
 const id='people.performance.review';
 assert.equal(LEGACY_CAPABILITY_RULES[id].moduleEntitlement,'performance_reviews');
 assert.equal(legacyCapabilityHref(id,org),'/desempeno?empresa='+org);
 assert.equal(check(id,{...valid,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 assert.equal(check(id,{...valid,verifiedModules:{performance_reviews:false}}).state,'entitlement_required');
 assert.equal(check(id,{...valid,verifiedModules:{performance_reviews:null}}).state,'verification_unavailable');
 assert.equal(check(id,{...valid,flags:{...flags,performanceReviews:false}}).state,'feature_disabled');
 const server=read('lib/legacy-capability-preflight-server.ts');
 assert.match(server,/ctx\.supabase\.rpc\('has_module_access',\{p_org:organizationId,p_entitlement:'performance_reviews'\}\)/);
 assert.match(server,/featureId==='people\.performance\.review'/);
 assert.doesNotMatch(server,/p_actor:.*performance_reviews/);
 const page=read('app/desempeno/page.tsx');
 assert.match(page,/p_entitlement: "performance_reviews"/);
 assert.match(page,/performanceReviewsEnabled\(\)/);
 const api=read('app/api/company-capabilities/route.ts');
 assert.match(api,/verified:decision\.state==='permission_verified'/);
 assert.match(api,/routePreflight:decision\.state==='legacy_prerequisites_verified'/);
});

test('reports distinguish owner-only ROI from manager radar and employee-only succession',()=>{
 assert.equal(legacyCapabilityHref('intelligence.analytics.open',org),'/analytics');
 assert.equal(legacyCapabilityHref('intelligence.learning_roi.view',org),'/teams/'+org+'/impact');
 assert.equal(legacyCapabilityHref('intelligence.talent_radar.view',org),'/teams/'+org+'/radar');
 assert.equal(legacyCapabilityHref('intelligence.readiness.view',org),'/teams/'+org+'/readiness');
 assert.equal(legacyCapabilityHref('intelligence.succession.view',org),'/teams/'+org+'/succession');
 assert.equal(legacyCapabilityHref('intelligence.monthly.view',org),'/teams/'+org+'/monthly');
 assert.equal(check('intelligence.learning_roi.view',{...valid,organizationRole:'manager'}).state,'role_required');
 assert.equal(check('intelligence.learning_roi.view',{...valid,employeeAudience:false}).state,'audience_required');
 assert.equal(check('intelligence.learning_roi.view',{...valid,employeeAudience:null}).state,'verification_unavailable');
 assert.equal(check('intelligence.learning_roi.view',{...valid,flags:{...flags,workspace:false}}).state,'feature_disabled');
 assert.equal(check('intelligence.talent_radar.view',{...valid,organizationRole:'learner'}).state,'role_required');
 assert.equal(check('intelligence.talent_radar.view',{...valid,organizationRole:'supervisor'}).state,'legacy_prerequisites_verified');
 assert.equal(check('intelligence.readiness.view',{...valid,flags:{...flags,toolLabs:false}}).state,'feature_disabled');
 assert.equal(check('intelligence.monthly.view',{...valid,organizationRole:'learner'}).state,'role_required');
 assert.equal(check('intelligence.succession.view',{...valid,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 assert.equal(check('intelligence.succession.view',{...valid,employeeAudience:false}).state,'audience_required');
 assert.match(read('app/teams/[organizationId]/impact/page.tsx'),/own\.data\.member_kind!=='employee'/);
 assert.match(read('app/teams/[organizationId]/succession/page.tsx'),/own\.data\.member_kind!=='employee'/);
 assert.match(read('lib/monthly-report-server.ts'),/organizationView\(org,\['owner','admin','manager','supervisor'\]\)/);
 assert.match(read('app/teams/[organizationId]/radar/page.tsx'),/organizationView\(org,MANAGERS\)/);
});

test('links reject forged organization ids, and legacy rights never bypass target RLS',()=>{
 for(const id of added){
  assert.equal(legacyCapabilityHref(id,'../../outside'),null,id);
  assert.equal(legacyCapabilityHref(id,'not-a-uuid'),null,id);
 }
 assert.equal(legacyCapabilityHref('intelligence.succession.view',org),'/teams/'+org+'/succession');
 const preflight=read('lib/legacy-capability-preflight.ts');
 assert.match(preflight,/rule\.moduleEntitlement&&ctx\.verifiedModules/);
 assert.match(preflight,/rule\.source==='admins'/);
 const server=read('lib/legacy-capability-preflight-server.ts');
 assert.match(server,/result\.data\.member_kind==='employee'/);
 assert.match(server,/ctx\.company\.id!==organizationId/);
 assert.match(server,/session\.revalidate\(\)/);
 // Our new layer doesn't write to auth, Stripe or company data.
 assert.doesNotMatch(server,/createAdminSupabase|service_role|\.insert\(|\.upsert\(|\.update\(/);
 assert.match(read('app/teams/[organizationId]/capabilities/page.tsx'),/evaluateLegacyPrerequisites\(feature,legacy\)/);
});
