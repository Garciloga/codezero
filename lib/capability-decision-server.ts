import 'server-only';
import type {companyContext} from './company-server.ts';
import {evaluateCapability,type CapabilityDecision,type VerifiedModuleContext} from './capability-decision.ts';
import {featureById} from './feature-catalog.ts';
import {LEGACY_CAPABILITY_RULES} from './legacy-capability-preflight.ts';
import {companyLegacyCapabilityDecision} from './legacy-capability-preflight-server.ts';
import {TALENT_CAPABILITY_RULES} from './talent-capability-preflight.ts';
import {companyTalentCapabilityDecision} from './talent-capability-preflight-server.ts';

type CompanyContext=NonNullable<Awaited<ReturnType<typeof companyContext>>>;

export const UNKNOWN_CAPABILITY_CONTEXT:VerifiedModuleContext={
 entitlementGranted:null,role:null,roleVerified:false,employeeRegistered:false,runtimeReady:null
};

/**
 * One actor, one organization, two existing trusted RPCs. Both resolve against
 * auth.uid() and the existing entitlements; callers must first check companyContext.
 * Neither roles nor user IDs are accepted from client input.
 */
export async function companyOperationalCapabilityContext(
 ctx:CompanyContext,
 organizationId:string
):Promise<VerifiedModuleContext>{
 if(ctx.company.id!==organizationId)return UNKNOWN_CAPABILITY_CONTEXT;
 try {
 const [access,tt]=await Promise.all([
  ctx.supabase.rpc('has_module_access',{p_org:organizationId,p_entitlement:'time_tracking'}),
  ctx.supabase.rpc('tt_my_context',{p_org:organizationId})
 ]);
 const validObject=tt.data!==null&&typeof tt.data==='object'&&!Array.isArray(tt.data);
 const row=validObject?tt.data as {role?:unknown;employee_id?:unknown}:null;
 return {
  entitlementGranted:access.error?null:typeof access.data==='boolean'?access.data:null,
  role:!tt.error&&typeof row?.role==='string'?row.role:null,
  roleVerified:!tt.error&&Boolean(row)&&('role' in (row??{})),
  employeeRegistered:!tt.error&&typeof row?.employee_id==='string'
   &&/^[0-9a-f-]{36}$/i.test(row.employee_id),
  // This module's current source of truth is has_module_access + tt_my_context;
  // there is no additional feature flag in its existing page-context.
  runtimeReady:null
 };
 } catch {
  // Unavailable network/backend must never be interpreted as a valid grant.
  return UNKNOWN_CAPABILITY_CONTEXT;
 }
}

export async function companyCapabilityDecision(
 ctx:CompanyContext,organizationId:string,featureId:string
):Promise<CapabilityDecision|null>{
 const feature=featureById(featureId);
 if(!feature)return null;
 if(TALENT_CAPABILITY_RULES[featureId as keyof typeof TALENT_CAPABILITY_RULES])
  return companyTalentCapabilityDecision(ctx,organizationId,featureId);
 if(LEGACY_CAPABILITY_RULES[featureId])
  return companyLegacyCapabilityDecision(ctx,organizationId,featureId);
 const context=await companyOperationalCapabilityContext(ctx,organizationId);
 return evaluateCapability(feature,context);
}
