import 'server-only';
import {createAdminSupabase} from '../../admin';
import {consumeRateLimit} from '../../rate-limit';
import {commercialPreviewEnabled, leadCapture, type Lead} from './policy';
import {formToken, handleIntake} from './intake';
import {notifyNewLead} from '../../crm-leads-server';
import {captureArgs} from '../../crm-leads';

export const intakeReady=()=>commercialPreviewEnabled(process.env) &&
  (process.env.TALENT_COMMERCIAL_FORM_SECRET?.length??0)>=32 &&
  /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(process.env.TALENT_COMMERCIAL_CRM_ACTOR_ID??'') &&
  process.env.GARCILOGA_OPERATIONS_ENABLED==='1' &&
  process.env.TALENT_COMMERCIAL_INTAKE_APPROVED==='1' &&
  Boolean(process.env.TALENT_COMMERCIAL_ORIGIN) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
export const issueFormToken=()=>intakeReady()?formToken(process.env.TALENT_COMMERCIAL_FORM_SECRET!):'';

export async function saveCommercialLead(lead:Lead,dedupeKey:string) {
  const admin=createAdminSupabase();
  // RPC verifies the configured actor is active owner/admin, creates or updates the
  // prospect, records the inbound activity and the owner notices atomically and
  // idempotently. No user-controlled actor/tenant, no private reads.
  const {data,error}=await admin.rpc('crm_capture_lead',captureArgs(process.env.TALENT_COMMERCIAL_CRM_ACTOR_ID!,dedupeKey,leadCapture(lead)));
  const row=Array.isArray(data)?data[0]:data;
  if(error || typeof row?.intake_id!=='string')throw Error('CRM_UNAVAILABLE');
  // Email is best effort and deduplicated by intake id; it never fails the request.
  if(row.created)await notifyNewLead(admin,row.intake_id).catch(()=>null);
  return row;
}
export const commercialIntake=(req:Request)=>handleIntake(req,{
  env:process.env,consume:async(key,limit,seconds)=>(await consumeRateLimit(key,limit,seconds)).allowed,
  save:saveCommercialLead,
});
