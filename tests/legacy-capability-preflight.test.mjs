import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FEATURE_CATALOG,featureById} from '../lib/feature-catalog.ts';
import {CAPABILITY_CHECK_LABELS} from '../lib/capability-decision.ts';
import {
 LEGACY_CAPABILITY_RULES,evaluateLegacyPrerequisites,legacyCapabilityHref
} from '../lib/legacy-capability-preflight.ts';

const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';
const flags={courseAssignments:true,playbooks:true,growthAdvanced:true,toolLabs:true,
 prisma:true,prismaExperience:true,prismaConversation:true,enterpriseMessaging:true,roleTraining:true,
 workshops:true,prismaAcademy:true,performanceReviews:true,opportunities:true,
 talentOnDemand:true,talentOperations:true,talentIntelligence:true};
const base={authenticatedActive:true,organizationMember:true,organizationRole:'owner',
 personalPrismaAccess:true,emailConfirmed:true,organizationMemberKind:'employee',
 performanceLicensed:true,talentPipelineAuthorized:true,talentIntelligenceAuthorized:true,flags};
const decision=(id,ctx=base)=>evaluateLegacyPrerequisites(featureById(id),ctx);

test('catalog schema never confuses dependencies with paid entitlements',()=>{
 assert.equal(FEATURE_CATALOG.length,45);
 const ids=new Set(FEATURE_CATALOG.map(f=>f.id));
 assert.equal(ids.size,FEATURE_CATALOG.length);
 for(const feature of FEATURE_CATALOG){
  assert.ok(feature.entitlementKey===null||typeof feature.entitlementKey==='string',
   'entitlementKey must be string or null: '+feature.id);
  assert.ok(Array.isArray(feature.dependencies),'dependencies must be a list: '+feature.id);
  assert.ok(feature.dependencies.every(id=>typeof id==='string'&&ids.has(id)&&id!==feature.id),
   'dependencies must reference other existing capabilities: '+feature.id);
 }
 for(const id of ['academy.assignments.manage','academy.campaigns.manage',
  'prisma.decisions.explore','prisma.evidence.review',
  'skills.projectproof.team','growth.plan90.team']){
  const feature=featureById(id);
  assert.equal(feature.entitlementKey,null,'never bill dependencies as a module: '+id);
  assert.equal(feature.dependencies.length,1,'one proper prerequisite: '+id);
 }
});

test('forty implemented route preflights across seven suites',()=>{
 const ids=Object.keys(LEGACY_CAPABILITY_RULES);
 assert.equal(ids.length,40);
 assert.deepEqual([...new Set(ids.map(id=>id.split('.')[0]))].sort(),['academy','growth','intelligence','people','prisma','skills','talent']);
 for(const id of ids){
  const feature=featureById(id);
  const rule=LEGACY_CAPABILITY_RULES[id];
  assert.ok(feature,'known catalog feature: '+id);
  assert.equal(feature.stage,'route_mapped',id);
  assert.equal(feature.entitlementKey,id==='people.performance.review'?'performance_reviews':null,'no invented paid entitlement '+id);
  assert.equal(decision(id).state,'legacy_prerequisites_verified',id);
  assert.ok(legacyCapabilityHref(id,org)?.startsWith('/'),id);
 }
 assert.equal(decision('talent.operations.track').state,'legacy_prerequisites_verified','Talent authz explicitly checked');
 assert.equal(decision('people.messages.open').state,'legacy_prerequisites_verified','enterprise RPC must explicitly verify plan');
 assert.equal(decision('skills.projectproof.team').state,'legacy_prerequisites_verified','destination still enforces human review and team scope');
 assert.equal(Object.keys(CAPABILITY_CHECK_LABELS).length,13);
});

test('learner has company academy, personal skills and Prisma but not management views',()=>{
 const learner={...base,organizationRole:'learner'};
 for(const id of ['academy.corporate.open','academy.resources.open','skills.profile.view',
   'prisma.scenarios.open','people.oneonone.meet','skills.projectproof.personal',
   'skills.passport.view','skills.certificates.view','people.onboarding.manage','people.messages.open',
   'growth.plan90.view','growth.mobility.view','growth.mentoring.personal','growth.mentoring.team',
   'intelligence.analytics.open','intelligence.readiness.view','intelligence.succession.view',
   'academy.positions.learn','academy.practice.start','academy.workshops.join',
   'prisma.evidence.review','people.performance.review','growth.opportunities.view',
   'talent.services.browse','talent.on_demand.request','talent.operations.track','talent.intelligence.view'])
  assert.equal(decision(id,learner).state,'legacy_prerequisites_verified',id);
 for(const id of ['academy.assignments.manage','skills.team.review',
   'people.organization.view','people.team.progress','skills.projectproof.team',
   'growth.plan90.team','intelligence.learning_roi.view','intelligence.talent_radar.view','intelligence.monthly.view',
   'academy.campaigns.manage'])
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
 assert.equal(decision('people.onboarding.manage',{...base,flags:{...flags,toolLabs:false}}).state,'feature_disabled');
 assert.equal(decision('growth.mobility.view',{...base,flags:{...flags,roleTraining:false}}).state,'feature_disabled');
 assert.equal(decision('growth.mentoring.team',{...base,flags:{...flags,growthAdvanced:false}}).state,'feature_disabled');
 assert.equal(decision('intelligence.readiness.view',{...base,flags:{...flags,toolLabs:false}}).state,'feature_disabled');
 assert.equal(decision('growth.mentoring.personal',{...base,emailConfirmed:false}).state,'email_confirmation_required');
 assert.equal(decision('growth.mentoring.personal',{...base,emailConfirmed:null}).state,'verification_unavailable');
 assert.equal(decision('intelligence.succession.view',{...base,organizationMemberKind:'partner'}).state,'company_employee_required');
 assert.equal(decision('intelligence.succession.view',{...base,organizationMemberKind:null}).state,'verification_unavailable');
 assert.equal(decision('intelligence.learning_roi.view',{...base,organizationRole:'manager'}).state,'role_required');
 assert.equal(decision('intelligence.learning_roi.view',{...base,organizationRole:'admin',organizationMemberKind:'partner'}).state,'company_employee_required');
 assert.equal(decision('people.messages.open',{...base,flags:{...flags,enterpriseMessaging:false}}).state,'entitlement_required');
 assert.equal(decision('people.messages.open',{...base,flags:{...flags,enterpriseMessaging:null}}).state,'verification_unavailable');
 assert.equal(decision('academy.positions.learn',{...base,flags:{...flags,roleTraining:false}}).state,'feature_disabled');
 assert.equal(decision('academy.workshops.join',{...base,flags:{...flags,workshops:false}}).state,'feature_disabled');
 assert.equal(decision('academy.campaigns.manage',{...base,flags:{...flags,courseAssignments:false}}).state,'feature_disabled');
 assert.equal(decision('prisma.evidence.review',{...base,flags:{...flags,prismaAcademy:false}}).state,'feature_disabled');
 assert.equal(decision('people.performance.review',{...base,flags:{...flags,performanceReviews:false}}).state,'feature_disabled');
 assert.equal(decision('people.performance.review',{...base,performanceLicensed:false}).state,'entitlement_required');
 assert.equal(decision('people.performance.review',{...base,performanceLicensed:null}).state,'verification_unavailable');
 assert.equal(decision('growth.opportunities.view',{...base,flags:{...flags,opportunities:false}}).state,'feature_disabled');
 assert.equal(decision('talent.on_demand.request',{...base,flags:{...flags,talentOnDemand:false}}).state,'feature_disabled');
 assert.equal(decision('talent.operations.track',{...base,flags:{...flags,talentOperations:false}}).state,'feature_disabled');
 assert.equal(decision('talent.intelligence.view',{...base,flags:{...flags,talentIntelligence:false}}).state,'feature_disabled');
 assert.equal(decision('talent.operations.track',{...base,talentPipelineAuthorized:false}).state,'talent_access_required');
 assert.equal(decision('talent.operations.track',{...base,talentPipelineAuthorized:null}).state,'verification_unavailable');
 assert.equal(decision('talent.intelligence.view',{...base,talentIntelligenceAuthorized:false}).state,'talent_access_required');
 assert.equal(decision('talent.intelligence.view',{...base,talentIntelligenceAuthorized:null}).state,'verification_unavailable');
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
 assert.equal(decision('skills.projectproof.team').dependenciesVerified,true);
 assert.equal(decision('growth.plan90.team').dependenciesVerified,true);
 assert.equal(decision('academy.campaigns.manage').dependenciesVerified,true);
 assert.equal(decision('prisma.evidence.review').dependenciesVerified,true);
});

test('links are fixed and cannot be used for open redirects or another tenant',()=>{
 assert.equal(legacyCapabilityHref('academy.assignments.manage',org),'/teams/'+org+'/courses');
 assert.equal(legacyCapabilityHref('prisma.scenarios.open',org),'/detroid/capitulos');
 assert.equal(legacyCapabilityHref('people.organization.view',org),'/teams/'+org+'/organization');
 assert.equal(legacyCapabilityHref('skills.profile.view',org),'/competencies');
 assert.equal(legacyCapabilityHref('skills.projectproof.personal',org),'/project-proof');
 assert.equal(legacyCapabilityHref('skills.projectproof.team',org),'/teams/'+org+'/project-proof');
 assert.equal(legacyCapabilityHref('skills.passport.view',org),'/pasaporte');
 assert.equal(legacyCapabilityHref('skills.certificates.view',org),'/certificates');
 assert.equal(legacyCapabilityHref('people.onboarding.manage',org),'/teams/'+org+'/onboarding');
 assert.equal(legacyCapabilityHref('people.messages.open',org),'/teams/'+org+'/messages');
 assert.equal(legacyCapabilityHref('growth.plan90.view',org),'/plan-90');
 assert.equal(legacyCapabilityHref('growth.plan90.team',org),'/teams/'+org+'/growth-plan');
 assert.equal(legacyCapabilityHref('growth.mobility.view',org),'/growth/mobility');
 assert.equal(legacyCapabilityHref('growth.mentoring.personal',org),'/mentoring');
 assert.equal(legacyCapabilityHref('growth.mentoring.team',org),'/teams/'+org+'/mentor-match');
 assert.equal(legacyCapabilityHref('intelligence.analytics.open',org),'/analytics');
 assert.equal(legacyCapabilityHref('intelligence.learning_roi.view',org),'/teams/'+org+'/impact');
 assert.equal(legacyCapabilityHref('intelligence.talent_radar.view',org),'/teams/'+org+'/radar');
 assert.equal(legacyCapabilityHref('intelligence.readiness.view',org),'/teams/'+org+'/readiness');
 assert.equal(legacyCapabilityHref('intelligence.succession.view',org),'/teams/'+org+'/succession');
 assert.equal(legacyCapabilityHref('intelligence.monthly.view',org),'/teams/'+org+'/monthly');
 assert.equal(legacyCapabilityHref('academy.positions.learn',org),'/role-training');
 assert.equal(legacyCapabilityHref('academy.practice.start',org),'/practicar');
 assert.equal(legacyCapabilityHref('academy.workshops.join',org),'/workshops');
 assert.equal(legacyCapabilityHref('academy.campaigns.manage',org),'/teams/'+org+'/training-campaigns');
 assert.equal(legacyCapabilityHref('prisma.evidence.review',org),'/detroid/academia');
 assert.equal(legacyCapabilityHref('people.performance.review',org),'/desempeno?empresa='+org);
 assert.equal(legacyCapabilityHref('growth.opportunities.view',org),'/oportunidades');
 assert.equal(legacyCapabilityHref('talent.services.browse',org),'/talent');
 assert.equal(legacyCapabilityHref('talent.on_demand.request',org),'/talent/on-demand');
 assert.equal(legacyCapabilityHref('talent.operations.track',org),'/talent/operaciones');
 assert.equal(legacyCapabilityHref('talent.intelligence.view',org),'/talent/inteligencia');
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
 assert.match(server,/rpc\('company_learning_plan'/);
 assert.match(server,/p_actor:ctx\.user\.id,p_org:organizationId/);
 assert.match(server,/\.select\('member_kind'\)/);
 assert.match(server,/\.eq\('user_id',ctx\.user\.id\)/);
 assert.match(server,/\.eq\('active',true\)/);
 assert.match(server,/ctx\.user\.email_confirmed_at/);
 assert.match(server,/roleTrainingEnabled\(\)/);
 assert.match(server,/workshopsEnabled\(\)/);
 assert.match(server,/prismaAcademyEnabled\(\)/);
 assert.match(server,/performanceReviewsEnabled\(\)/);
 assert.match(server,/p_entitlement:'performance_reviews'/);
 assert.match(server,/requireTalent\(organizationId,'vacancies.read','talent.pipeline'\)/);
 assert.match(server,/requireTalent\(organizationId,'billing.read','talent.intelligence'\)/);
 assert.match(server,/talent\.role==='owner'/);
 assert.match(server,/opportunitiesEnabled\(\)/);
 assert.doesNotMatch(server,/body\.role|user_metadata|update\(|insert\(|delete\(/);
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

test('Phase 6 route guards remain authoritative for personal evidence, team scoping and actions',()=>{
 const personal=file('app/project-proof/page.tsx');
 assert.match(personal,/accountNavigation\(\)/);
 assert.match(personal,/personalPortfolioData\(user\.user\.id\)/);
 const team=file('app/teams/[organizationId]/project-proof/page.tsx');
 assert.match(team,/organizationView\(org,\['owner','admin','manager','supervisor'\]\)/);
 assert.match(team,/\.eq\('organization_id',org\)\.in\('learner_id',ids\)/);
 const passport=file('app/pasaporte/page.tsx');
 assert.match(passport,/accountNavigation\(\)/);
 assert.match(passport,/\.eq\('subject_id',account\.user\.id\)/);
 const certificates=file('app/certificates/page.tsx');
 assert.match(certificates,/workspaceUser\(\)/);
 assert.match(certificates,/\.eq\('user_id',session\.user\.id\)/);
 const onboarding=file('app/teams/[organizationId]/onboarding/page.tsx');
 assert.match(onboarding,/toolLabsEnabled\(\)/);
 assert.match(onboarding,/rpc\('onboarding_state_v2'/);
 assert.match(onboarding,/p_actor:session\.user\.id/);
 const milestones=file('app/api/onboarding/milestone/route.ts');
 assert.match(milestones,/rpc\('set_onboarding_milestone_v2'/);
 const message=file('app/teams/[organizationId]/messages/page.tsx');
 assert.match(message,/companyContext\(org\)/);
 assert.match(message,/rpc\('company_learning_plan'/);
 assert.match(message,/plan!=='enterprise'/);
 assert.match(message,/organization_team_grants/);
 const messageAction=file('app/api/company/messages/route.ts');
 assert.match(messageAction,/rpc\('send_company_message'/);
 assert.match(messageAction,/rpc\('remove_company_message'/);
});

test('Phase 7 original route guards still protect Growth and Business Intelligence',()=>{
 const plan=file('app/plan-90/page.tsx');
 assert.match(plan,/accountNavigation\(\)/);
 assert.match(plan,/a\.profile\?\.status!=='active'/);
 const plans=file('app/teams/[organizationId]/growth-plan/page.tsx');
 assert.match(plans,/trainingPlanContext\(org\)/);
 const training=file('lib/training-plans-server.ts');
 assert.match(training,/organizationView\(org,MANAGERS\)/);
 assert.match(training,/MANAGERS\.includes\(d\.own\.role\)/);
 const mobility=file('app/growth/mobility/page.tsx');
 assert.match(mobility,/roleTrainingEnabled\(\)/);
 assert.match(mobility,/trainingPerson\(account\.user\.id,org\)/);
 const mentoring=file('app/mentoring/page.tsx');
 assert.match(mentoring,/socialSession\(\)/);
 const social=file('lib/social-server.ts');
 assert.match(social,/email_confirmed_at/);
 const mentorMatch=file('app/teams/[organizationId]/mentor-match/page.tsx');
 assert.match(mentorMatch,/growthAdvancedEnabled\(\)/);
 assert.match(mentorMatch,/\.eq\('user_id',session\.user\.id\)\.eq\('active',true\)/);
 const analytics=file('app/analytics/analytics-screen.tsx');
 assert.match(analytics,/accountNavigation\(\)/);
 assert.match(analytics,/\['owner','admin'\]\.includes\(org\.role\)/);
 const impact=file('app/teams/[organizationId]/impact/page.tsx');
 assert.match(impact,/\['owner','admin'\]\.includes\(own\.data\.role\)/);
 assert.match(impact,/own\.data\.member_kind!=='employee'/);
 const radar=file('app/teams/[organizationId]/radar/page.tsx');
 assert.match(radar,/organizationView\(org,MANAGERS\)/);
 const readiness=file('app/teams/[organizationId]/readiness/page.tsx');
 assert.match(readiness,/toolLabsEnabled\(\)/);
 assert.match(readiness,/rpc\('organization_activity_progress'/);
 const succession=file('app/teams/[organizationId]/succession/page.tsx');
 assert.match(succession,/own\.data\.member_kind!=='employee'/);
 assert.match(succession,/\['owner','admin'\]\.includes\(own\.data\.role\)/);
 const monthly=file('lib/monthly-report-server.ts');
 assert.match(monthly,/organizationView\(org,\['owner','admin','manager','supervisor'\]\)/);
 assert.match(monthly,/d\.own\.role/);
 const business=file('app/oportunidades/page.tsx');
 assert.match(business,/hasOpportunitiesAccess\(session\)/);
 assert.equal(decision('growth.opportunities.view').state,'legacy_prerequisites_verified','only navigation; paid access is NOT presumed');
 assert.equal(decision('growth.opportunities.view').entitlementKey,null,'paid addon remains separate');
 const opportunityServer=file('lib/opportunities-server.ts');
 assert.match(opportunityServer,/account_addons/);
 assert.match(opportunityServer,/paid_until/);
});

test('Phase 8 original route guards and distinct Talent billing remain authoritative',()=>{
 const training=file('app/role-training/page.tsx');
 assert.match(training,/roleTrainingEnabled\(\)/);
 assert.match(training,/roleTrainingSession\(\)/);
 const practice=file('app/practicar/page.tsx');
 assert.match(practice,/accountNavigation\(\)/);
 const workshops=file('app/workshops/page.tsx');
 assert.match(workshops,/workshopsEnabled\(\)/);
 assert.match(workshops,/workspaceUser\(\)/);
 const campaign=file('app/teams/[organizationId]/training-campaigns/page.tsx');
 assert.match(campaign,/courseAssignmentsEnabled\(\)/);
 assert.match(campaign,/courseAssignmentContext\(org\)/);
 const academy=file('app/detroid/academia/page.tsx');
 assert.match(academy,/prismaAcademyEnabled\(\)/);
 assert.match(academy,/personalPrismaLearning\(\)/);
 const prismaLearning=file('lib/detroid/learning-server.ts');
 assert.match(prismaLearning,/personalDetroidSession\(\)/);
 assert.match(prismaLearning,/session\.user\.id!==prisma\.actor\.id/);
 assert.match(prismaLearning,/await prisma\.revalidate\(\)/);
 const perf=file('app/desempeno/page.tsx');
 assert.match(perf,/performanceReviewsEnabled\(\)/);
 assert.match(perf,/p_entitlement: "performance_reviews"/);
 assert.match(perf,/accessChecks\[index\]\?\.data === true/);
 assert.equal(featureById('people.performance.review').entitlementKey,'performance_reviews');
 const opportunity=file('app/oportunidades/page.tsx');
 assert.match(opportunity,/hasOpportunitiesAccess\(session\)/);
 const onDemand=file('app/talent/on-demand/page.tsx');
 assert.match(onDemand,/TALENT_ON_DEMAND_ENABLED/);
 assert.match(onDemand,/TALENT_OD_STRIPE_LIVE_ENABLED/);
 const talentHome=file('app/talent/[[...path]]/page.tsx');
 assert.match(talentHome,/href="\/talent\/planes"/);
 assert.match(talentHome,/onDemand\?/);
 const pipeline=file('app/talent/operaciones/page.tsx');
 assert.match(pipeline,/operationsEnabled\(\)/);
 assert.match(pipeline,/requireTalent\(m\.organization_id,'vacancies.read','talent.pipeline'\)/);
 const intelligence=file('lib/talent/intelligence/server.ts');
 assert.match(intelligence,/TALENT_INTELLIGENCE_ENABLED/);
 assert.match(intelligence,/requireTalent\(org, "billing.read", "talent.intelligence"\)/);
 assert.match(intelligence,/ctx\.role !== "owner"/);
});
