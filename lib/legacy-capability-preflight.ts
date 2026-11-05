import {featureById, type FeatureSpec} from './feature-catalog.ts';
import type {CapabilityCheck, CapabilityDecision} from './capability-decision.ts';

/**
 * Phase 5: read-only prerequisites of EXISTING route guards, not a new
 * commercial entitlement system. No unsupported feature can become enabled.
 * A passing preflight means: "you may try the existing route"; RLS, feature
 * gates, scope, record consent and contract checks still run at destination.
 */
export type LegacyFlag = 'courseAssignments'|'playbooks'|'growthAdvanced'|
 'prisma'|'prismaExperience'|'prismaConversation'|'toolLabs'|'enterpriseMessaging'|'roleTraining'|
 'workshops'|'prismaAcademy'|'performanceReviews'|'opportunities'|'talentOnDemand'|'talentOperations'|'talentIntelligence';
export type LegacyRule={
 source:'membership'|'leaders'|'personal'|'personalPrisma'|'verifiedEmail'|'employee'|'ownerEmployee'|
 'performanceLicensed'|'talentPipeline'|'talentIntelligence';
 flag:LegacyFlag|null;
 href:string;
};
export const LEGACY_CAPABILITY_RULES:Readonly<Record<string,LegacyRule>>={
 'academy.courses.browse':{source:'personal',flag:null,href:'/courses'},
 'academy.corporate.open':{source:'membership',flag:null,href:'/teams/:organizationId/academy'},
 'academy.assignments.manage':{source:'leaders',flag:'courseAssignments',href:'/teams/:organizationId/courses'},
 'academy.resources.open':{source:'membership',flag:'playbooks',href:'/teams/:organizationId/playbooks'},
 'prisma.scenarios.open':{source:'personalPrisma',flag:'prisma',href:'/detroid/capitulos'},
 'prisma.decisions.explore':{source:'personalPrisma',flag:'prismaExperience',href:'/detroid/experiencia'},
 'prisma.conversations.practice':{source:'personalPrisma',flag:'prismaConversation',href:'/detroid/conversaciones'},
 'skills.profile.view':{source:'personal',flag:null,href:'/competencies'},
 // Skills team view additionally authorizes organization_activity_progress
 // in the destination RPC; we verify only its documented prerequisites here.
 'skills.team.review':{source:'leaders',flag:'toolLabs',href:'/teams/:organizationId/skills'},
 'people.organization.view':{source:'leaders',flag:null,href:'/teams/:organizationId/organization'},
 'people.team.progress':{source:'leaders',flag:null,href:'/teams/:organizationId/progress'},
 'people.oneonone.meet':{source:'membership',flag:'growthAdvanced',href:'/teams/:organizationId/one-on-ones'},
 // Phase 6 — evidence and documentation remain owner-only in their destination.
 'skills.projectproof.personal':{source:'personal',flag:null,href:'/project-proof'},
 'skills.projectproof.team':{source:'leaders',flag:null,href:'/teams/:organizationId/project-proof'},
 'skills.passport.view':{source:'personal',flag:null,href:'/pasaporte'},
 'skills.certificates.view':{source:'personal',flag:null,href:'/certificates'},
 // Onboarding RPC decides which milestones the actor may confirm for each person.
 'people.onboarding.manage':{source:'membership',flag:'toolLabs',href:'/teams/:organizationId/onboarding'},
 // Existing company_learning_plan RPC must return enterprise for company channels.
 'people.messages.open':{source:'membership',flag:'enterpriseMessaging',href:'/teams/:organizationId/messages'},
 // Phase 7: personal growth, team development and intelligence are separate scopes.
 'growth.plan90.view':{source:'personal',flag:null,href:'/plan-90'},
 'growth.plan90.team':{source:'leaders',flag:null,href:'/teams/:organizationId/growth-plan'},
 'growth.mobility.view':{source:'personal',flag:'roleTraining',href:'/growth/mobility'},
 // Public mentoring is a personal social workflow; verified email required by socialSession.
 'growth.mentoring.personal':{source:'verifiedEmail',flag:null,href:'/mentoring'},
 'growth.mentoring.team':{source:'membership',flag:'growthAdvanced',href:'/teams/:organizationId/mentor-match'},
 'intelligence.analytics.open':{source:'personal',flag:null,href:'/analytics'},
 // Impact studies: active employee owner/admin; no privilege inferred from company membership.
 'intelligence.learning_roi.view':{source:'ownerEmployee',flag:null,href:'/teams/:organizationId/impact'},
 'intelligence.talent_radar.view':{source:'leaders',flag:null,href:'/teams/:organizationId/radar'},
 'intelligence.readiness.view':{source:'membership',flag:'toolLabs',href:'/teams/:organizationId/readiness'},
 // Every active employee sees only their own nominations; administrative mutations require owner/admin.
 'intelligence.succession.view':{source:'employee',flag:null,href:'/teams/:organizationId/succession'},
 'intelligence.monthly.view':{source:'leaders',flag:null,href:'/teams/:organizationId/monthly'},
 // Phase 8: training, academy practice and approved Prisma learning.
 'academy.positions.learn':{source:'personal',flag:'roleTraining',href:'/role-training'},
 'academy.practice.start':{source:'personal',flag:null,href:'/practicar'},
 'academy.workshops.join':{source:'personal',flag:'workshops',href:'/workshops'},
 'academy.campaigns.manage':{source:'leaders',flag:'courseAssignments',href:'/teams/:organizationId/training-campaigns'},
 'prisma.evidence.review':{source:'personalPrisma',flag:'prismaAcademy',href:'/detroid/academia'},
 // Existing performance_reviews entitlement is checked against the signed-in actor.
 'people.performance.review':{source:'performanceLicensed',flag:'performanceReviews',href:'/desempeno?empresa=:organizationId'},
 // This personal paid module opens its own existing checkout when not licensed.
 'growth.opportunities.view':{source:'personal',flag:'opportunities',href:'/oportunidades'},
 // Talent products have their OWN billing and authorization paths, never company core entitlements.
 'talent.services.browse':{source:'membership',flag:null,href:'/talent'},
 'talent.on_demand.request':{source:'membership',flag:'talentOnDemand',href:'/talent/on-demand'},
 'talent.operations.track':{source:'talentPipeline',flag:'talentOperations',href:'/talent/operaciones'},
 'talent.intelligence.view':{source:'talentIntelligence',flag:'talentIntelligence',href:'/talent/inteligencia'}
};
export type LegacyPreflightContext={
 /** Trusted via companyContext + active verified profile, not browser JSON. */
 authenticatedActive:boolean;
 organizationMember:boolean;
 organizationRole:string|null;
 /** Existing personalDetroidSession + revalidate; not org entitlements. */
 personalPrismaAccess:boolean|null;
 /** Verified auth user from companyContext; missing email confirmation cannot pass mentoring. */
 emailConfirmed:boolean|null;
 /** Loaded from active organization_memberships via signed-in RLS, not a user-provided role. */
 organizationMemberKind:string|null;
 /** Existing public.has_module_access, actor-scoped and company-scoped. */
 performanceLicensed:boolean|null;
 /** Existing requireTalent permission, not core company membership or SaaS seat. */
 talentPipelineAuthorized:boolean|null;
 talentIntelligenceAuthorized:boolean|null;
 flags:Readonly<Record<LegacyFlag,boolean|null>>;
};
const LEADERS=['owner','admin','manager','supervisor'] as const;

export function evaluateLegacyPrerequisites(
 feature:FeatureSpec, ctx:LegacyPreflightContext
):CapabilityDecision|null{
 if(feature.stage==='planned')return null;
 const rule=LEGACY_CAPABILITY_RULES[feature.id];
 if(!rule)return null; // Keep unreviewed functions on their original guards.
 const base={
  featureId:feature.id,
  state:'verification_unavailable' as CapabilityCheck,
  entitlementKey:feature.entitlementKey,
  source:'existing_route_preflight' as const,
  roleRequirement:rule.source==='leaders'?LEADERS:rule.source==='ownerEmployee'?['owner','admin']:[] as readonly string[],
  dependenciesVerified:false
 };
 if(!ctx.authenticatedActive||!ctx.organizationMember||!ctx.organizationRole)
  return {...base,state:'verification_unavailable'};
 if(rule.source==='leaders'&&!LEADERS.includes(ctx.organizationRole as typeof LEADERS[number]))
  return {...base,state:'role_required'};
 if(rule.source==='ownerEmployee'&&!['owner','admin'].includes(ctx.organizationRole))
  return {...base,state:'role_required'};
 if(rule.source==='employee'||rule.source==='ownerEmployee'){
  if(ctx.organizationMemberKind===null)return {...base,state:'verification_unavailable'};
  if(ctx.organizationMemberKind!=='employee')return {...base,state:'company_employee_required'};
 }
 if(rule.source==='verifiedEmail'&&ctx.emailConfirmed!==true)
  return {...base,state:ctx.emailConfirmed===false?'email_confirmation_required':'verification_unavailable'};
 if(rule.source==='performanceLicensed'&&ctx.performanceLicensed!==true)
  return {...base,state:ctx.performanceLicensed===false?'entitlement_required':'verification_unavailable'};
 if(rule.source==='talentPipeline'&&ctx.talentPipelineAuthorized!==true)
  return {...base,state:ctx.talentPipelineAuthorized===false?'talent_access_required':'verification_unavailable'};
 if(rule.source==='talentIntelligence'&&ctx.talentIntelligenceAuthorized!==true)
  return {...base,state:ctx.talentIntelligenceAuthorized===false?'talent_access_required':'verification_unavailable'};
 if(rule.flag!==null&&ctx.flags[rule.flag]!==true){
  if(ctx.flags[rule.flag]!==false)return {...base,state:'verification_unavailable'};
  // Unlike a disabled runtime flag, this is a validated plan/contract prerequisite.
  return {...base,state:rule.flag==='enterpriseMessaging'?'entitlement_required':'feature_disabled'};
 }
 if(rule.source==='personalPrisma'&&ctx.personalPrismaAccess!==true)
  return {...base,state:ctx.personalPrismaAccess===false?'personal_access_required':'verification_unavailable'};
 // Dependency is not a paid entitlement. Confirm that the prerequisites
 // represented by the dependency also pass; personal Prisma chapter route.
 const depsOK=feature.dependencies.every(id=>{
  const dep=featureById(id);
  const depRule=LEGACY_CAPABILITY_RULES[id];
  if(!dep||!depRule||dep.stage==='planned')return false;
  if(depRule.flag&&ctx.flags[depRule.flag]!==true)return false;
  if(depRule.source==='personalPrisma'&&ctx.personalPrismaAccess!==true)return false;
  if(depRule.source==='leaders'&&!LEADERS.includes(ctx.organizationRole as typeof LEADERS[number]))return false;
  if(depRule.source==='ownerEmployee'&&!['owner','admin'].includes(ctx.organizationRole??''))return false;
  if((depRule.source==='employee'||depRule.source==='ownerEmployee')&&ctx.organizationMemberKind!=='employee')return false;
  if(depRule.source==='verifiedEmail'&&ctx.emailConfirmed!==true)return false;
  if(depRule.source==='performanceLicensed'&&ctx.performanceLicensed!==true)return false;
  if(depRule.source==='talentPipeline'&&ctx.talentPipelineAuthorized!==true)return false;
  if(depRule.source==='talentIntelligence'&&ctx.talentIntelligenceAuthorized!==true)return false;
  return true;
 });
 return {...base,dependenciesVerified:depsOK,state:depsOK?'legacy_prerequisites_verified':'verification_unavailable'};
}

/** URLs are hardcoded. Only trusted UUIDs can be interpolated; no open redirects. */
export function legacyCapabilityHref(featureId:string,organizationId:string):string|null{
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(organizationId))return null;
 const rule=LEGACY_CAPABILITY_RULES[featureId];
 if(!rule)return null;
 return rule.href.replace(':organizationId',encodeURIComponent(organizationId));
}
