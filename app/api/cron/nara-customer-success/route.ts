import {createHmac,timingSafeEqual} from 'node:crypto';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsEnabled} from '../../../../lib/operations-feature';
import {verifiedCustomerSuccessSuggestions} from '../../../../lib/crm-customer-success-server';
import {naraCustomerSuccessShard,mexicoDayKey} from '../../../../lib/nara/customer-success-autopilot-policy';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{
 'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',
}});
function cronAuthorized(req:Request):boolean{
 const secret=process.env.CRON_SECRET;
 if(!secret||secret.length<32)return false;
 const header=req.headers.get('authorization')??'';
 if(!header.startsWith('Bearer '))return false;
 const token=header.slice(7);
 if(token.length!==secret.length)return false;
 return timingSafeEqual(
  createHmac('sha256',secret).update('nara-customer-success').digest(),
  createHmac('sha256',token).update('nara-customer-success').digest()
 );
}

/** Daily internal draft generation only. No email, webhooks, pushes or billing.
 * Off by default; both flags must be enabled to write anything.
 * A valid OWNER must be configured, independently authorized by database RPC.
 * Runs through a small rotating shard, never processes unbounded accounts.
 */
export async function GET(req:Request){
 if(!operationsEnabled()||process.env.GARCILOGA_NARA_CS_AUTOPILOT_ENABLED!=='1'||
    process.env.GARCILOGA_NARA_CS_INTERNAL_DRAFTS_ENABLED!=='1')
  return json({error:'NOT_FOUND'},404);
 if(!cronAuthorized(req))return json({error:'FORBIDDEN'},403);
 const actor=process.env.GARCILOGA_NARA_OWNER_ID??'';
 if(!uuid.test(actor))return json({error:'OWNER_NOT_CONFIGURED'},503);
 const admin=createAdminSupabase();
 const verified=await admin.from('profiles').select('id,role').eq('id',actor).eq('role','owner').maybeSingle();
 if(verified.error||!verified.data)return json({error:'OWNER_NOT_AUTHORIZED'},403);
 const counts=await admin.from('crm_accounts').select('id',{count:'exact',head:true})
  .eq('stage','won').not('organization_id','is',null);
 if(counts.error||counts.count===null)return json({error:'ACCOUNTS_UNAVAILABLE'},503);
 const now=new Date();
 const shard=naraCustomerSuccessShard(counts.count,now);
 // One lease per Mexico-local day and shard. Completed shards never run again;
 // partial runs may retry with an incremented attempt and a fresh lease.
 const claim=await admin.rpc('crm_cs_monitor_claim',{
  p_actor:actor,p_day:mexicoDayKey(now),p_shard:shard.index,
  p_shard_count:shard.shardCount,p_account_total:counts.count,
 });
 if(claim.error)return json({error:'MONITOR_CLAIM_UNAVAILABLE'},503);
 if(claim.data?.claimed===false)return json({
  alreadyProcessed:true,scanned:0,created:0,existing:0,skipped:0,errors:0,
  shard:shard.index,shardCount:shard.shardCount,
  source:'nara_cs_autopilot',outboundSent:false,spendAllowed:false,
 });
 if(claim.data?.claimed!==true||!uuid.test(claim.data.run_id??'')||
    !uuid.test(claim.data.lease_token??''))
  return json({error:'MONITOR_LEASE_INVALID'},503);
 const runId=claim.data.run_id as string;
 const leaseToken=claim.data.lease_token as string;
 let selectedData:{id:string;organization_id:string|null}[]=[];
 if(counts.count>0){
  const selected=await admin.from('crm_accounts').select('id,organization_id')
   .eq('stage','won').not('organization_id','is',null).order('id',{ascending:true})
   .range(shard.offset,shard.offset+shard.maxAccounts-1);
  // Failed discovery is not a completed run. The lease remains 'running'
  // for a bounded interval, then can be claimed again for a safe retry.
  if(selected.error||!selected.data)return json({error:'ACCOUNT_SHARD_UNAVAILABLE'},503);
  selectedData=selected.data;
 }
 let scanned=0,created=0,existing=0,skipped=0,errors=0;
 for(const account of selectedData){
  if(!account.organization_id){skipped++;continue;}
  scanned++;
  try{
   const suggestions=await verifiedCustomerSuccessSuggestions(admin,account.id,account.organization_id);
   if(suggestions.length===0){skipped++;continue;}
   for(const item of suggestions.slice(0,shard.maxDraftsPerAccount)){
    const saved=await admin.rpc('crm_capture_customer_success_autodraft',{
     p_account:account.id,p_actor:actor,p_key:item.key,p_priority:item.priority,
     p_title:item.title,p_reason:item.reason,
    });
    if(saved.error||typeof saved.data?.created!=='boolean')
     throw new Error('NARA_CS_DRAFT_SAVE_UNAVAILABLE');
    if(saved.data.created)created++;
    else existing++;
   }
  }catch{
   // A failed account does not prevent other tenants from being evaluated.
   // Return partial status so operators can retry this shard on the same day.
   errors++;
  }
 }
 const finished=await admin.rpc('crm_cs_monitor_finish',{
  p_actor:actor,p_run:runId,p_token:leaseToken,
  p_scanned:scanned,p_created:created,p_existing:existing,
  p_skipped:skipped,p_errors:errors,
 });
 if(finished.error||finished.data?.recorded!==true)
  return json({error:'MONITOR_RECEIPT_UNAVAILABLE',outboundSent:false,spendAllowed:false},503);
 console.info('nara_customer_success_internal_monitor',JSON.stringify({
  dayShard:shard.index,shards:shard.shardCount,scanned,created,existing,skipped,errors,
  receiptStatus:finished.data.status,
  externalRequests:0,outboundSent:false,spendAllowed:false,
 }));
 return json({
  scanned,created,existing,skipped,errors,shard:shard.index,shardCount:shard.shardCount,
  partial:errors>0,runRecorded:true,receiptStatus:finished.data.status,
  source:'nara_cs_autopilot',outboundSent:false,spendAllowed:false,
 },errors>0?503:200);
}
