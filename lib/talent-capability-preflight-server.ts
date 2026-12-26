import 'server-only';
import type {companyContext} from './company-server.ts';
import {requireTalent} from './talent/server/authz.ts';
import {TalentError} from './talent/core/errors.ts';
import {operationsEnabled} from './talent/operations/workspace.ts';
import {
 TALENT_CAPABILITY_RULES,evaluateTalentPrerequisites,
 type TalentPreflightContext
} from './talent-capability-preflight.ts';
import {featureById} from './feature-catalog.ts';
import type {CapabilityDecision} from './capability-decision.ts';

type CompanyContext=NonNullable<Awaited<ReturnType<typeof companyContext>>>;

/** Authorize the exact company actor via the existing Talent backend.
 * No candidate, vacancy, client, billing or private permission rows are returned.
 */
async function existingTalentPermission(
 ctx:CompanyContext,organizationId:string,
 action:'operations'|'intelligence'
):Promise<boolean|null>{
 try {
  const actor=action==='operations'
   ?await requireTalent(organizationId,'vacancies.read','talent.pipeline')
   :await requireTalent(organizationId,'billing.read','talent.intelligence');
  if(actor.organizationId!==organizationId||actor.userId!==ctx.user.id)return null;
  if(action==='intelligence')
   return actor.role==='owner'&&actor.flags.some(f=>f.flag==='talent.intelligence'&&f.enabled===true);
  return true;
 }catch(error){
  if(error instanceof TalentError){
   if(error.code==='TALENT_DISABLED'||error.code==='TALENT_FORBIDDEN')return false;
  }
  return null;
 }
}

export async function companyTalentPreflightContext(
 ctx:CompanyContext,organizationId:string,
 includeOperations=true,includeIntelligence=true
):Promise<TalentPreflightContext>{
 const valid=ctx.company.id===organizationId&&ctx.profile.status==='active';
 const onDemandEnabled=process.env.TALENT_ON_DEMAND_ENABLED==='1';
 const opReady=operationsEnabled();
 const intelReady=process.env.TALENT_ENABLED==='1'
  &&process.env.TALENT_INTELLIGENCE_ENABLED==='1';
 if(!valid)return {
  companyScopeVerified:false,onDemandEnabled:false,operationsEnabled:false,
  intelligenceEnabled:false,operationsAuthorized:null,intelligenceAuthorized:null
 };
 const [operationsAuthorized,intelligenceAuthorized]=await Promise.all([
  includeOperations&&opReady?existingTalentPermission(ctx,organizationId,'operations'):Promise.resolve(null),
  includeIntelligence&&intelReady?existingTalentPermission(ctx,organizationId,'intelligence'):Promise.resolve(null)
 ]);
 return {companyScopeVerified:true,onDemandEnabled,operationsEnabled:opReady,
  intelligenceEnabled:intelReady,operationsAuthorized,intelligenceAuthorized};
}

export async function companyTalentCapabilityDecision(
 ctx:CompanyContext,org:string,id:string
):Promise<CapabilityDecision|null>{
 const feature=featureById(id);
 if(!feature||!TALENT_CAPABILITY_RULES[id as keyof typeof TALENT_CAPABILITY_RULES])return null;
 const context=await companyTalentPreflightContext(
  ctx,org,id==='talent.operations.track',id==='talent.intelligence.view'
 );
 return evaluateTalentPrerequisites(feature,context);
}
