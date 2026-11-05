import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {featureById} from '../lib/feature-catalog.ts';
import {CAPABILITY_CHECK_LABELS} from '../lib/capability-decision.ts';
import {
 LEGACY_CAPABILITY_RULES,evaluateLegacyPrerequisites,legacyCapabilityHref
} from '../lib/legacy-capability-preflight.ts';

const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const flags={courseAssignments:true,playbooks:true,growthAdvanced:true,toolLabs:true,
 prisma:true,prismaExperience:true,prismaConversation:true,prismaAcademy:true,
 workspace:true,roleTraining:true,workshops:true,performanceReviews:true,opportunities:true};
const base={authenticatedActive:true,organizationMember:true,organizationRole:'owner',
 personalPrismaAccess:true,employeeAudience:true,enterpriseContract:true,emailConfirmed:true,mentoringStorageReady:true,
 verifiedModules:{performance_reviews:true},flags};
const decision=(id,ctx=base)=>evaluateLegacyPrerequisites(featureById(id),ctx);

test('thirty-nine existing route guards registered across six customer suites',()=>{
 const ids=Object.keys(LEGACY_CAPABILITY_RULES);
 assert.equal(ids.length,39);
 assert.deepEqual([...new Set(ids.map(id=>id.split('.')[0]))].sort(),['academy','growth','intelligence','people','prisma','skills']);
 for(const id of ids){
  const feature=featureById(id);
  const rule=LEGACY_CAPABILITY_RULES[id];
  assert.ok(feature,'known catalog feature: '+id);
  assert.equal(feature.stage,'route_mapped',id);
  assert.equal(feature.entitlementKey,null,'no invented paid entitlement '+id);
  assert.equal(decision(id).state,id==='growth.opportunities.view'?'purchase_path_available':'legacy_prerequisites_verified',id);
  assert.ok(legacyCapabilityHref(id,org)?.startsWith('/'),id);
 }
 assert.equal(decision('talent.operations.track'),null);
 assert.equal(decision('people.messages.open').state,'legacy_prerequisites_verified','Enterprise messaging only after contract verified');
 assert.equal(decision('skills.projectproof.team').state,'legacy_prerequisites_verified','review route still enforces scope');
 assert.equal(decision('academy.campaigns.manage').state,'legacy_prerequisites_verified','campaign prerequisites are mapped');
 assert.equal(Object.keys(CAPABILITY_CHECK_LABELS).length,16);
});

test('learner has company academy, personal skills and Prisma but not management views',()=>{
 const learner={...base,organizationRole:'learner'};
 for(const id of ['academy.corporate.open','academy.resources.open','skills.profile.view',
   'prisma.scenarios.open','people.oneonone.meet'])
  assert.equal(decision(id,learner).state,'legacy_prerequisites_verified',id);
 for(const id of ['academy.assignments.manage','skills.team.review',
   'people.organization.view','people.team.progress'])
  assert.equal(decision(id,learner).state,'role_required',id);
});

test('flags and personal identity must be confirmed, never guessed',()=>{
 assert.equal(decision('academy.assignments.manage',{...base,flags:{...flags,courseAssignments:false}}).state,'feature_disabled');
 assert.equal(decision('skills.team.review',{...base,flags:{...flags,toolLabs:false}}).state,'feature_disabled');
 assert.equal(decision('people.oneonone.meet',{...base,flags:{...flags,growthAdvanced:false}}).state,'feature_disabled');
 assert.equal(decision('prisma.scenarios.open',{...base,personalPrismaAccess:false}).state,'personal_access_required');
 assert.equal(decision('prisma.scenarios.open',{...base,personalPrismaAccess:null}).state,'verification_unavailable');
 assert.equal(decision('prisma.scenarios.open',{...base,flags:{...flags,prisma:false}}).state,'feature_disabled');
 assert.equal(decision('prisma.decisions.explore',{...base,flags:{...flags,prismaExperience:false}}).state,'feature_disabled');
 assert.equal(decision('prisma.conversations.practice',{...base,flags:{...flags,prismaConversation:false}}).state,'feature_disabled');
 assert.equal(decision('academy.corporate.open',{...base,authenticatedActive:false}).state,'verification_unavailable');
 assert.equal(decision('academy.corporate.open',{...base,organizationMember:false}).state,'verification_unavailable');
 assert.equal(decision('people.organization.view',{...base,organizationRole:null}).state,'verification_unavailable');
});

test('dependent experience requires the prerequisites of the Prisma chapter',()=>{
 const x=decision('prisma.decisions.explore');
 assert.equal(x.dependenciesVerified,true);
 assert.equal(x.entitlementKey,null);
 assert.equal(x.source,'existing_route_preflight');
 const d=decision('prisma.decisions.explore',{...base,flags:{...flags,prisma:false}});
 assert.notEqual(d.state,'legacy_prerequisites_verified');
 assert.equal(decision('academy.assignments.manage').dependenciesVerified,true);
});

test('links are fixed and cannot be used for open redirects or another tenant',()=>{
 assert.equal(legacyCapabilityHref('academy.assignments.manage',org),'/teams/'+org+'/courses');
 assert.equal(legacyCapabilityHref('prisma.scenarios.open',org),'/detroid/capitulos');
 assert.equal(legacyCapabilityHref('people.organization.view',org),'/teams/'+org+'/organization');
 assert.equal(legacyCapabilityHref('skills.profile.view',org),'/competencies');
 assert.equal(legacyCapabilityHref('academy.assignments.manage','invalid/../e'),null);
 assert.equal(legacyCapabilityHref('academy.assignments.manage',''),null);
 assert.equal(legacyCapabilityHref('admin.crm',org),null);
});

test('server preflight obtains verified session and flags, not client roles or billable rights',()=>{
 const server=file('lib/legacy-capability-preflight-server.ts');
 assert.match(server,/ctx\.company\.id!==organizationId/);
 assert.match(server,/ctx\.profile\.status!=='active'/);
 assert.match(server,/ctx\.membership\.role/);
 assert.match(server,/personalDetroidSession\(\)/);
 assert.match(server,/session\.actor\.id===ctx\.user\.id/);
 assert.match(server,/session\.revalidate\(\)/);
 assert.doesNotMatch(server,/createAdminSupabase|service_role|body\.role|user_metadata/);
 const merged=file('lib/capability-decision-server.ts');
 assert.match(merged,/LEGACY_CAPABILITY_RULES\[featureId\]/);
 assert.match(merged,/companyLegacyCapabilityDecision\(ctx,organizationId,featureId\)/);
 const view=file('app/teams/[organizationId]/capabilities/page.tsx');
 assert.match(view,/evaluateLegacyPrerequisites\(feature,legacy\)/);
 assert.match(view,/legacyCapabilityHref\(feature\.id,org\)/);
 const api=file('app/api/company-capabilities/route.ts');
 assert.match(api,/routePreflight:decision\.state==='legacy_prerequisites_verified'/);
 assert.match(api,/verified:decision\.state==='permission_verified'/);
 assert.match(api,/no-store/);
});

test('course assignment feature points to existing manager course route',()=>{
 const feature=featureById('academy.assignments.manage');
 assert.equal(feature.routePattern,'/teams/:organizationId/courses');
 const actual=file('app/teams/[organizationId]/courses/page.tsx');
 assert.match(actual,/courseAssignmentsEnabled\(\)/);
 assert.match(actual,/courseAssignmentContext\(org\)/);
});

test('missing authentication or tenant membership fails closed across all legacy routes',()=>{
 for(const id of Object.keys(LEGACY_CAPABILITY_RULES)){
  assert.equal(decision(id,{...base,authenticatedActive:false}).state,'verification_unavailable',id+' unauthenticated');
  assert.equal(decision(id,{...base,organizationMember:false}).state,'verification_unavailable',id+' outside tenant');
  assert.equal(decision(id,{...base,organizationRole:null}).state,'verification_unavailable',id+' unverified role');
 }
});

test('employee audience and role boundaries remain distinct',()=>{
 assert.equal(decision('skills.projectproof.team',{...base,organizationRole:'learner'}).state,'role_required');
 assert.equal(decision('people.onboarding.manage',{...base,organizationRole:'learner'}).state,'role_required');
 assert.equal(decision('people.onboarding.manage',{...base,organizationRole:'supervisor'}).state,'legacy_prerequisites_verified');
 assert.equal(decision('intelligence.learning_roi.view',{...base,organizationRole:'manager'}).state,'role_required');
 assert.equal(decision('intelligence.learning_roi.view',{...base,employeeAudience:false}).state,'audience_required');
 assert.equal(decision('intelligence.succession.view',{...base,organizationRole:'learner'}).state,'legacy_prerequisites_verified');
 assert.equal(decision('intelligence.succession.view',{...base,employeeAudience:false}).state,'audience_required');
 assert.equal(decision('intelligence.succession.view',{...base,employeeAudience:null}).state,'verification_unavailable');
});

test('Enterprise messaging and performance entitlement cannot be inferred from membership',()=>{
 const messages='people.messages.open';
 assert.equal(decision(messages,{...base,enterpriseContract:false}).state,'contract_required');
 assert.equal(decision(messages,{...base,enterpriseContract:null}).state,'verification_unavailable');
 assert.equal(decision(messages,{...base,organizationMember:false}).state,'verification_unavailable');
 assert.equal(decision(messages).state,'legacy_prerequisites_verified');
 const performance='people.performance.review';
 assert.equal(decision(performance,{...base,verifiedModules:{performance_reviews:false}}).state,'entitlement_required');
 assert.equal(decision(performance,{...base,verifiedModules:{performance_reviews:null}}).state,'verification_unavailable');
 assert.equal(decision(performance,{...base,flags:{...flags,performanceReviews:false}}).state,'feature_disabled');
 assert.equal(decision(performance).state,'legacy_prerequisites_verified');
});

test('personal mentoring and paid opportunities require original safeguards',()=>{
 const mentoring='growth.mentoring.personal';
 assert.equal(decision(mentoring,{...base,emailConfirmed:false}).state,'email_confirmation_required');
 assert.equal(decision(mentoring,{...base,emailConfirmed:null}).state,'verification_unavailable');
 assert.equal(decision(mentoring,{...base,mentoringStorageReady:false}).state,'verification_unavailable');
 const opportunities='growth.opportunities.view';
 assert.equal(decision(opportunities).state,'purchase_path_available');
 assert.equal(decision(opportunities,{...base,flags:{...flags,opportunities:false}}).state,'feature_disabled');
 assert.equal(decision(opportunities,{...base,flags:{...flags,workspace:null}}).state,'verification_unavailable');
});
