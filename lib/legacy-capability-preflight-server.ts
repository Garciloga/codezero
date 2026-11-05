import 'server-only';
import type {companyContext} from './company-server.ts';
import {courseAssignmentsEnabled} from './course-assignments.ts';
import {playbooksEnabled} from './company-playbooks.ts';
import {growthAdvancedEnabled} from './growth-suite/advanced-feature.ts';
import {toolLabsEnabled} from './tool-labs.ts';
import {workspaceEnabled} from './workspace-sandbox.ts';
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
 includeEmployeeAudience:boolean=true
):Promise<LegacyPreflightContext>{
 const empty:LegacyPreflightContext={
  authenticatedActive:false,organizationMember:false,organizationRole:null,
  personalPrismaAccess:null,employeeAudience:null,enterpriseContract:null,
  flags:{courseAssignments:null,playbooks:null,growthAdvanced:null,toolLabs:null,workspace:null,
   prisma:null,prismaExperience:null,prismaConversation:null}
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
 const [employeeAudience,enterpriseContract]=await Promise.all([
  includeEmployeeAudience?ctx.supabase.from('organization_memberships').select('member_kind')
   .eq('organization_id',organizationId).eq('user_id',ctx.user.id).eq('active',true).maybeSingle()
   .then(result=>result.error||!result.data?null:result.data.member_kind!=='partner')
   .catch(()=>null):Promise.resolve(null),
  includeMessaging?enterpriseMessagingContractPreflight(ctx,organizationId):Promise.resolve(null)
 ]);
 return {
  authenticatedActive:true,organizationMember:true,
  organizationRole:ctx.membership.role,
  personalPrismaAccess,employeeAudience,enterpriseContract,
  flags:{
   courseAssignments:courseAssignmentsEnabled(),
   playbooks:playbooksEnabled(),
   growthAdvanced:growthAdvancedEnabled(),
   toolLabs:toolLabsEnabled(),
   workspace:workspaceEnabled(),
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
  featureId==='people.messages.open',featureId==='people.onboarding.personal'
 );
 return evaluateLegacyPrerequisites(feature,preflight);
}
