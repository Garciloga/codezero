import 'server-only';
import {createAdminSupabase} from '../../admin';
import {consumeRateLimit} from '../../rate-limit';
import {commercialPreviewEnabled, crmLeadArgs, type Lead} from './policy';
import {formToken, handleIntake} from './intake';

export const intakeReady=()=>commercialPreviewEnabled(process.env) &&
  (process.env.TALENT_COMMERCIAL_FORM_SECRET?.length??0)>=32 &&
  /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(process.env.TALENT_COMMERCIAL_CRM_ACTOR_ID??'') &&
  process.env.GARCILOGA_OPERATIONS_ENABLED==='1' &&
  process.env.TALENT_COMMERCIAL_INTAKE_APPROVED==='1' &&
  Boolean(process.env.TALENT_COMMERCIAL_ORIGIN) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
export const issueFormToken=()=>intakeReady()?formToken(process.env.TALENT_COMMERCIAL_FORM_SECRET!):'';

export async function saveCommercialLead(lead:Lead) {
  const admin=createAdminSupabase();
  // Existing RPC verifies the configured actor is active owner/admin and atomically
  // creates account+contact+activity. No user-controlled actor/tenant, no private reads.
  const {data,error}=await admin.rpc('crm_create_account',crmLeadArgs(lead,process.env.TALENT_COMMERCIAL_CRM_ACTOR_ID!));
  if(error || typeof data!=='string')throw Error('CRM_UNAVAILABLE');
}
export const commercialIntake=(req:Request)=>handleIntake(req,{
  env:process.env,consume:async(key,limit,seconds)=>(await consumeRateLimit(key,limit,seconds)).allowed,
  save:saveCommercialLead,
});
