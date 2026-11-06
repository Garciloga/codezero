import {createAdminSupabase} from '../../../../lib/admin';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {captureArgs} from '../../../../lib/crm-leads';
import {notifyNewLead} from '../../../../lib/crm-leads-server';
import {handleOrganicLead,organicLeadCapture,type OrganicLead} from '../../../../lib/organic-leads';
import {queueOrganicAcknowledgement} from '../../../../lib/organic-leads-server';
import {queueEmailVerification} from '../../../../lib/organic-email-verification-server';

export const runtime='nodejs';

async function save(lead:OrganicLead,dedupeKey:string){
 const admin=createAdminSupabase();
 // The existing CRM RPC authorizes the server-configured platform actor and
 // atomically creates/updates a prospect with owner/admin in-app notifications.
 const {data,error}=await admin.rpc('crm_capture_lead',
   captureArgs(process.env.GARCILOGA_LEAD_CRM_ACTOR_ID!,dedupeKey,organicLeadCapture(lead)));
 const row=Array.isArray(data)?data[0]:data;
 if(error||typeof row?.intake_id!=='string')throw Error('CRM_UNAVAILABLE');
 // Existing email outbox is optional and idempotent; it cannot fail capture.
 if(row.created){
  await notifyNewLead(admin,row.intake_id).catch(()=>null);
  await queueOrganicAcknowledgement(admin,row.intake_id,lead).catch(()=>null);
  if(lead.marketing)await queueEmailVerification(admin,row.intake_id,lead.email).catch(()=>null);
 }
 return row;
}

export async function POST(req:Request){
 return handleOrganicLead(req,{
  env:process.env,
  consume:async(bucket,limit,seconds)=>(await consumeRateLimit(bucket,limit,seconds)).allowed,
  save,
 });
}
