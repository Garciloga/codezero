import {featureById, type FeatureSpec} from './feature-catalog.ts';
import type {CapabilityCheck, CapabilityDecision} from './capability-decision.ts';

/**
 * Phase 5: read-only prerequisites of EXISTING route guards, not a new
 * commercial entitlement system. No unsupported feature can become enabled.
 * A passing preflight means: "you may try the existing route"; RLS, feature
 * gates, scope, record consent and contract checks still run at destination.
 */
export type LegacyFlag = 'courseAssignments'|'playbooks'|'growthAdvanced'|
 'prisma'|'prismaExperience'|'prismaConversation'|'prismaAcademy'|
 'toolLabs'|'workspace'|'roleTraining'|'workshops'|'performanceReviews'|'opportunities';
export type LegacyRule={
 source:'membership'|'leaders'|'admins'|'personal'|'personalPrisma';
 flag:LegacyFlag|null;
 href:string;
 audience?:'employee';
 contract?:'enterprise';
 moduleEntitlement?:'performance_reviews';
 requiresConfirmedEmail?:boolean;
 requiresMentoringStorage?:boolean;
 requiredFlags?:readonly LegacyFlag[];
 /** This route may show a separate purchase screen. This is not a license. */
 commercialEntry?:'personal_opportunities';
};
export const LEGACY_CAPABILITY_RULES:Readonly<Record<string,LegacyRule>>={
 'academy.courses.browse':{source:'personal',flag:null,href:'/courses'},
 'academy.positions.learn':{source:'personal',flag:'roleTraining',href:'/role-training'},
 'academy.practice.start':{source:'personal',flag:null,href:'/practicar'},
 'academy.workshops.join':{source:'personal',flag:'workshops',href:'/workshops'},
 'academy.corporate.open':{source:'membership',flag:null,href:'/teams/:organizationId/academy'},
 'academy.assignments.manage':{source:'leaders',flag:'courseAssignments',href:'/teams/:organizationId/courses'},
 'academy.campaigns.manage':{source:'leaders',flag:'courseAssignments',href:'/teams/:organizationId/training-campaigns'},
 'academy.resources.open':{source:'membership',flag:'playbooks',href:'/teams/:organizationId/playbooks'},
 'prisma.scenarios.open':{source:'personalPrisma',flag:'prisma',href:'/detroid/capitulos'},
 'prisma.decisions.explore':{source:'personalPrisma',flag:'prismaExperience',href:'/detroid/experiencia'},
 'prisma.evidence.review':{source:'personalPrisma',flag:'prismaAcademy',href:'/detroid/academia'},
 'prisma.conversations.practice':{source:'personalPrisma',flag:'prismaConversation',href:'/detroid/conversaciones'},
 'skills.profile.view':{source:'personal',flag:null,href:'/competencies'},
 'skills.projectproof.personal':{source:'personal',flag:null,href:'/project-proof'},
 'skills.projectproof.team':{source:'leaders',flag:null,href:'/teams/:organizationId/project-proof'},
 'skills.passport.view':{source:'personal',flag:null,href:'/pasaporte'},
 'skills.certificates.view':{source:'personal',flag:'workspace',href:'/certificates'},
 'skills.credentials.internal':{source:'membership',flag:'workspace',href:'/teams/:organizationId/credentials'},
 'skills.evidence.team':{source:'leaders',flag:null,href:'/teams/:organizationId/evidence'},
 // Skills team view additionally authorizes organization_activity_progress
 // in the destination RPC; we verify only its documented prerequisites here.
 'skills.team.review':{source:'leaders',flag:'toolLabs',href:'/teams/:organizationId/skills'},
 'growth.plan90.view':{source:'personal',flag:'roleTraining',href:'/plan-90'},
 'growth.plan90.team':{source:'leaders',flag:'roleTraining',href:'/teams/:organizationId/growth-plan'},
 'growth.mobility.view':{source:'personal',flag:'roleTraining',href:'/growth/mobility'},
 'growth.mentoring.personal':{source:'personal',flag:'workspace',href:'/mentoring',requiresConfirmedEmail:true,requiresMentoringStorage:true},
 'growth.mentoring.team':{source:'membership',flag:'growthAdvanced',href:'/teams/:organizationId/mentor-match'},
 'growth.opportunities.view':{source:'personal',flag:'opportunities',requiredFlags:['workspace'],href:'/oportunidades',commercialEntry:'personal_opportunities'},
 'people.organization.view':{source:'leaders',flag:null,href:'/teams/:organizationId/organization'},
 'people.team.progress':{source:'leaders',flag:null,href:'/teams/:organizationId/progress'},
 'people.onboarding.personal':{source:'membership',flag:'toolLabs',href:'/teams/:organizationId/my-onboarding',audience:'employee'},
 'people.onboarding.manage':{source:'leaders',flag:'toolLabs',href:'/teams/:organizationId/onboarding'},
 'people.messages.open':{source:'membership',flag:null,href:'/teams/:organizationId/messages',contract:'enterprise'},
 'people.performance.review':{source:'membership',flag:'performanceReviews',href:'/desempeno?empresa=:organizationId',moduleEntitlement:'performance_reviews'},
 'people.oneonone.meet':{source:'membership',flag:'growthAdvanced',href:'/teams/:organizationId/one-on-ones'},
 'intelligence.analytics.open':{source:'personal',flag:null,href:'/analytics'},
 'intelligence.learning_roi.view':{source:'admins',flag:'workspace',href:'/teams/:organizationId/impact',audience:'employee'},
 'intelligence.talent_radar.view':{source:'leaders',flag:null,href:'/teams/:organizationId/radar'},
 'intelligence.readiness.view':{source:'leaders',flag:'toolLabs',href:'/teams/:organizationId/readiness'},
 'intelligence.succession.view':{source:'membership',flag:'workspace',href:'/teams/:organizationId/succession',audience:'employee'},
 'intelligence.monthly.view':{source:'leaders',flag:null,href:'/teams/:organizationId/monthly'}
};
export type LegacyPreflightContext={
 /** Trusted via companyContext + active verified profile, not browser JSON. */
 authenticatedActive:boolean;
 organizationMember:boolean;
 organizationRole:string|null;
 /** Existing personalDetroidSession + revalidate; not org entitlements. */
 personalPrismaAccess:boolean|null;
 /** Profile audience from an active membership, needed for /my-onboarding. */
 employeeAudience:boolean|null;
 /** Exact active Enterprise contract evaluated with existing server-only RPC. */
 enterpriseContract:boolean|null;
 /** Only from the session user, never user_metadata. */
 emailConfirmed:boolean|null;
 /** The existing personal mentoring reader requires these three tables. */
 mentoringStorageReady:boolean|null;
 /** Existing auth-bound has_module_access for performance_reviews only. */
 verifiedModules:Readonly<Record<'performance_reviews',boolean|null>>;
 flags:Readonly<Record<LegacyFlag,boolean|null>>;
};
const LEADERS=['owner','admin','manager','supervisor'] as const;
const ADMINS=['owner','admin'] as const;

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
  roleRequirement:rule.source==='leaders'?LEADERS:
   rule.source==='admins'?ADMINS:[] as readonly string[],
  dependenciesVerified:false
 };
 if(!ctx.authenticatedActive||!ctx.organizationMember||!ctx.organizationRole)
  return {...base,state:'verification_unavailable'};
 if(rule.source==='leaders'&&!LEADERS.includes(ctx.organizationRole as typeof LEADERS[number]))
  return {...base,state:'role_required'};
 if(rule.source==='admins'&&!ADMINS.includes(ctx.organizationRole as typeof ADMINS[number]))
  return {...base,state:'role_required'};
 if(rule.audience==='employee'&&ctx.employeeAudience!==true)
  return {...base,state:ctx.employeeAudience===false?'audience_required':'verification_unavailable'};
 if(rule.contract==='enterprise'&&ctx.enterpriseContract!==true)
  return {...base,state:ctx.enterpriseContract===false?'contract_required':'verification_unavailable'};
 if(rule.requiresConfirmedEmail&&ctx.emailConfirmed!==true)
  return {...base,state:ctx.emailConfirmed===false?'email_confirmation_required':'verification_unavailable'};
 if(rule.requiresMentoringStorage&&ctx.mentoringStorageReady!==true)
  return {...base,state:'verification_unavailable'};
 const requiredFlags=[...(rule.flag===null?[]:[rule.flag]),...(rule.requiredFlags??[])];
 for(const key of requiredFlags){
  if(ctx.flags[key]!==true)
   return {...base,state:ctx.flags[key]===false?'feature_disabled':'verification_unavailable'};
 }
 if(rule.moduleEntitlement&&ctx.verifiedModules[rule.moduleEntitlement]!==true)
  return {...base,state:ctx.verifiedModules[rule.moduleEntitlement]===false?'entitlement_required':'verification_unavailable'};
 if(rule.source==='personalPrisma'&&ctx.personalPrismaAccess!==true)
  return {...base,state:ctx.personalPrismaAccess===false?'personal_access_required':'verification_unavailable'};
 // Dependency is not a paid entitlement. Confirm that the prerequisites
 // represented by the dependency also pass; personal Prisma chapter route.
 const depsOK=feature.dependencies.every(id=>{
  const dep=featureById(id);
  const depRule=LEGACY_CAPABILITY_RULES[id];
  if(!dep||!depRule||dep.stage==='planned')return false;
  if(depRule.flag&&ctx.flags[depRule.flag]!==true)return false;
  if(depRule.requiredFlags?.some(key=>ctx.flags[key]!==true))return false;
  if(depRule.requiresConfirmedEmail&&ctx.emailConfirmed!==true)return false;
  if(depRule.requiresMentoringStorage&&ctx.mentoringStorageReady!==true)return false;
  if(depRule.audience==='employee'&&ctx.employeeAudience!==true)return false;
  if(depRule.contract==='enterprise'&&ctx.enterpriseContract!==true)return false;
  if(depRule.source==='personalPrisma'&&ctx.personalPrismaAccess!==true)return false;
  if(depRule.source==='leaders'&&!LEADERS.includes(ctx.organizationRole as typeof LEADERS[number]))return false;
  if(depRule.source==='admins'&&!ADMINS.includes(ctx.organizationRole as typeof ADMINS[number]))return false;
  if(depRule.moduleEntitlement&&ctx.verifiedModules[depRule.moduleEntitlement]!==true)return false;
  return true;
 });
 return {...base,dependenciesVerified:depsOK,
  state:!depsOK?'verification_unavailable':
   rule.commercialEntry==='personal_opportunities'?'purchase_path_available':'legacy_prerequisites_verified'};
}

/** URLs are hardcoded. Only trusted UUIDs can be interpolated; no open redirects. */
export function legacyCapabilityHref(featureId:string,organizationId:string):string|null{
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(organizationId))return null;
 const rule=LEGACY_CAPABILITY_RULES[featureId];
 if(!rule)return null;
 return rule.href.replace(':organizationId',encodeURIComponent(organizationId));
}
