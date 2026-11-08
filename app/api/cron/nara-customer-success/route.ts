import {createHmac,timingSafeEqual} from 'node:crypto';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsEnabled} from '../../../../lib/operations-feature';
import {verifiedCustomerSuccessSuggestions} from '../../../../lib/crm-customer-success-server';
import {naraCustomerSuccessShard} from '../../../../lib/nara/customer-success-autopilot-policy';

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
 const shard=naraCustomerSuccessShard(counts.count,new Date());
 if(counts.count===0)return json({scanned:0,created:0,existing:0,skipped:0,
  errors:0,source:'nara_cs_autopilot',outboundSent:false,spendAllowed:false});
 const selected=await admin.from('crm_accounts').select('id,organization_id').eq('stage','won')
  .not('organization_id','is',null).order('id',{ascending:true})
  .range(shard.offset,shard.offset+shard.maxAccounts-1);
 if(selected.error||!selected.data)return json({error:'ACCOUNT_SHARD_UNAVAILABLE'},503);
 let scanned=0,created=0,existing=0,skipped=0,errors=0;
 for(const account of selected.data){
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
 console.info('nara_customer_success_internal_monitor',JSON.stringify({
  dayShard:shard.index,shards:shard.shardCount,scanned,created,existing,skipped,errors,
  externalRequests:0,outboundSent:false,spendAllowed:false,
 }));
 return json({
  scanned,created,existing,skipped,errors,shard:shard.index,shardCount:shard.shardCount,
  partial:errors>0,source:'nara_cs_autopilot',outboundSent:false,spendAllowed:false,
 },errors>0?503:200);
}
