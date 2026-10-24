import 'server-only';
import {operationsEnabled} from './operations-feature';
import {createAdminSupabase} from './admin';
import {deliverCompanyInvitation} from './company-invitation-delivery';
/** Only explicitly approved rows are claimed. No arbitrary recipients or ad hoc messages. */
export async function processCompanyImportQueue(limit=3){
 if(!operationsEnabled()||process.env.CODEZERO_INVITATION_EMAIL!=='1'||!process.env.RESEND_API_KEY||!process.env.CODEZERO_INVITATION_FROM)return {processed:0,sent:0,configured:false};
 const admin=createAdminSupabase();let processed=0,sent=0;
 for(let i=0;i<Math.min(10,Math.max(0,limit));i++){
  const {data,error}=await admin.rpc('claim_company_import_delivery');if(error)throw Error('QUEUE_UNAVAILABLE');
  const row=data?.[0];if(!row)break;
  const outcome=await deliverCompanyInvitation(row.invitation_id,row.approved_by);
  const saved=await admin.rpc('finish_company_import_delivery',{p_row:row.id,p_lease:row.lease,p_outcome:outcome});
  if(saved.error)throw Error('QUEUE_RESULT_UNAVAILABLE');processed++;if(outcome==='queued')sent++;
 }
 return {processed,sent};
}
