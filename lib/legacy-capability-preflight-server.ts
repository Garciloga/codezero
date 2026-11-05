import 'server-only';
import type {companyContext} from './company-server.ts';
import {courseAssignmentsEnabled} from './course-assignments.ts';
import {playbooksEnabled} from './company-playbooks.ts';
import {growthAdvancedEnabled} from './growth-suite/advanced-feature.ts';
import {toolLabsEnabled} from './tool-labs.ts';
import {workspaceEnabled} from './workspace-sandbox.ts';
import {roleTrainingEnabled} from './role-training-policy.ts';
import {workshopsEnabled} from './workshops.ts';
import {prismaAcademyEnabled} from './detroid/learning-server.ts';
import {performanceReviewsEnabled} from './perf/feature.ts';
import {opportunitiesEnabled} from './opportunities-server.ts';
import {personalMentoringStoragePreflight} from './mentoring-storage-preflight-server.ts';
import {enterpriseMessagingContractPreflight} from './enterprise-contract-preflight-server.ts';
import {detroidEnabled,prismaExperienceEnabled,personalDetroidSession} from './detroid/server.ts';
import {conversationEnabled} from './prisma-conversation/model.ts';
import {
 LEGACY_CAPABILITY_RULES,evaluateLegacyPrerequisites,
 type LegacyPreflightContext
} from './legacy-capability-preflight.ts';
import {featureById} from './feature-catalog.ts';
import type {CapabilityDecision} from './capability-decision.ts';

type CompanyContext=NonNullable<Awaited<ReturnType<typeof companyContext>>>;

/**
 * Existing source-of-truth gates only. The org and role were loaded from a
 * verified current user session and organization_memberships by companyContext.
 * This is never the billing/entitlement check for legacy products.
 */
export async function companyLegacyPreflightContext(
 ctx:CompanyContext,
 organizationId:string,
 includePersonalPrisma:boolean=true,
 includeMessaging:boolean=true,
 includeEmployeeAudience:boolean=true,
 includePerformance:boolean=true,
 includeMentoring:boolean=true
):Promise<LegacyPreflightContext>{
 const empty:LegacyPreflightContext={
  authenticatedActive:false,organizationMember:false,organizationRole:null,
  personalPrismaAccess:null,employeeAudience:null,enterpriseContract:null,emailConfirmed:null,
  mentoringStorageReady:null,
  verifiedModules:{performance_reviews:null},
  flags:{courseAssignments:null,playbooks:null,growthAdvanced:null,toolLabs:null,workspace:null,
   prisma:null,prismaExperience:null,prismaConversation:null,prismaAcademy:null,
   roleTraining:null,workshops:null,performanceReviews:null,opportunities:null}
 };
 if(ctx.company.id!==organizationId||ctx.profile.status!=='active')return empty;
 const prisma=detroidEnabled();
 let personalPrismaAccess:boolean|null=null;
 if(includePersonalPrisma){
  if(!prisma)personalPrismaAccess=false;
  else {
   try {
    const session=await personalDetroidSession();
    personalPrismaAccess=!!session&&session.actor.id===ctx.user.id&&await session.revalidate();
   } catch {
    personalPrismaAccess=null; // fail closed; never infer entitlement from a timeout
   }
  }
 }
 const [employeeAudience,enterpriseContract,performanceRight,mentoringStorageReady]=await Promise.all([
  includeEmployeeAudience?Promise.resolve(ctx.supabase.from('organization_memberships').select('member_kind')
   .eq('organization_id',organizationId).eq('user_id',ctx.user.id).eq('active',true).maybeSingle())
   .then(result=>result.error||!result.data?null:result.data.member_kind==='employee')
   .catch(()=>null):Promise.resolve(null),
  includeMessaging?enterpriseMessagingContractPreflight(ctx,organizationId):Promise.resolve(null),
  includePerformance?Promise.resolve(ctx.supabase.rpc('has_module_access',{p_org:organizationId,p_entitlement:'performance_reviews'}))
   .then(result=>result.error||typeof result.data!=='boolean'?null:result.data)
   .catch(()=>null):Promise.resolve(null),
  includeMentoring?personalMentoringStoragePreflight(ctx,organizationId):Promise.resolve(null)
 ]);
 return {
  authenticatedActive:true,organizationMember:true,
  organizationRole:ctx.membership.role,
  personalPrismaAccess,employeeAudience,enterpriseContract,
  emailConfirmed:typeof ctx.user.email_confirmed_at==='string'&&ctx.user.email_confirmed_at.length>0,
  mentoringStorageReady,
  verifiedModules:{performance_reviews:performanceRight},
  flags:{
   courseAssignments:courseAssignmentsEnabled(),
   playbooks:playbooksEnabled(),
   growthAdvanced:growthAdvancedEnabled(),
   toolLabs:toolLabsEnabled(),
   workspace:workspaceEnabled(),
   roleTraining:roleTrainingEnabled(),
   workshops:workshopsEnabled(),
   prismaAcademy:prismaAcademyEnabled(),
   performanceReviews:performanceReviewsEnabled(),
   opportunities:opportunitiesEnabled(),
   prisma,
   prismaExperience:prismaExperienceEnabled(),
   prismaConversation:conversationEnabled()
  }
 };
}

/** Existing route preflight is not a new commercial entitlement. */
export async function companyLegacyCapabilityDecision(
 ctx:CompanyContext,organizationId:string,featureId:string
):Promise<CapabilityDecision|null>{
 const feature=featureById(featureId);
 if(!feature||!LEGACY_CAPABILITY_RULES[featureId])return null;
 const preflight=await companyLegacyPreflightContext(
  ctx,organizationId,feature.suite==='prisma',
  featureId==='people.messages.open',
  LEGACY_CAPABILITY_RULES[featureId].audience==='employee',
  featureId==='people.performance.review',
  featureId==='growth.mentoring.personal'
 );
 return evaluateLegacyPrerequisites(feature,preflight);
}
