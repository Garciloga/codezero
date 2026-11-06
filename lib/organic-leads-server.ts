import 'server-only';
import {createAdminSupabase} from './admin';
import {organicAcknowledgement,type OrganicLead} from './organic-leads';

type Admin=ReturnType<typeof createAdminSupabase>;

/** Optional transactional receipt using the existing private, deduplicated,
 * suppression-aware notification outbox. OFF by default. Never bulk marketing. */
export async function queueOrganicAcknowledgement(admin:Admin,intakeId:string,lead:OrganicLead){
 if(process.env.GARCILOGA_LEAD_ACK_ENABLED!=='1')return 'disabled';
 const sender=process.env.GARCILOGA_LEAD_ACK_FROM;
 const app=process.env.NEXT_PUBLIC_APP_URL;
 if(!sender||!app)return 'unavailable';
 let message:{subject:string;text:string};
 try{message=organicAcknowledgement(lead,app);}catch{return 'unavailable';}
 const {error}=await admin.rpc('notify_email',{
  p_dedupe:'crm-ack:'+intakeId,p_template:'crm.lead_ack',
  p_category:'operations',p_user:null,p_email:lead.email.toLowerCase(),
  p_sender:sender,p_subject:message.subject,p_body:message.text,
 });
 // Queued != sent; suppression may be applied by the notification function.
 return error?'unavailable':'outbox_received';
}
