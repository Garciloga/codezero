import 'server-only';
import {createAdminSupabase} from './admin.ts';
import type {companyContext} from './company-server.ts';

type CompanyContext=NonNullable<Awaited<ReturnType<typeof companyContext>>>;

/**
 * Match the existing Enterprise messages page: company_learning_plan is
 * callable only by the trusted server in QA; authenticated clients cannot
 * EXECUTE it. The SQL also checks p_actor membership and contract validity.
 *
 * Authorization preflight only. No contract or member data is returned to UI.
 * The target route still invokes its own check on every request.
 */
export async function enterpriseMessagingContractPreflight(
 ctx:CompanyContext,
 organizationId:string
):Promise<boolean|null>{
 if(ctx.company.id!==organizationId||ctx.profile.status!=='active')return null;
 try {
  const [result,storage]=await Promise.all([
   createAdminSupabase().rpc('company_learning_plan',{
    p_actor:ctx.user.id,p_org:organizationId
   }),
   // Same authenticated RLS client used by the actual messages page.
   // The QA environment can lack organization_messages; never show a ready link.
   ctx.supabase.from('organization_messages').select('id',{head:true})
    .eq('organization_id',organizationId).limit(1)
  ]);
  if(storage.error||result.error||!(typeof result.data==='string'||result.data===null))return null;
  return result.data==='enterprise';
 }catch{
  return null; // fail closed on unavailable backend
 }
}
