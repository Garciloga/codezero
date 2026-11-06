import 'server-only';
import {createAdminSupabase} from './admin';
import {FOLLOWUP_BATCH_LIMIT,FOLLOWUP_MIN_AGE_MS,FOLLOWUP_MAX_AGE_MS,followupStatus,followupReady,followupMessage,followupDedupe,type FollowupCandidate} from './organic-followup';

type Admin=ReturnType<typeof createAdminSupabase>;
type Counters={scanned:number;eligible:number;queued:number;already_queued:number;blocked:number;not_open:number;errors:number};

/** Called by the protected daily cron, never by the public request.
 * A single follow-up lifetime per address, only with explicit marketing opt-in.
 * Queuing is NOT provider sending or delivery confirmation. */
export async function runOrganicFollowups(admin:Admin=createAdminSupabase(),now=new Date()){
 if(!followupReady(process.env))return {state:'disabled' as const};
 const secret=process.env.GARCILOGA_LEAD_FOLLOWUP_SECRET!;
 const app=process.env.NEXT_PUBLIC_APP_URL!;
 const sender=process.env.GARCILOGA_LEAD_FOLLOWUP_FROM!;
 const result:Counters={scanned:0,eligible:0,queued:0,already_queued:0,blocked:0,not_open:0,errors:0};
 const old=new Date(now.getTime()-FOLLOWUP_MAX_AGE_MS).toISOString();
 const recent=new Date(now.getTime()-FOLLOWUP_MIN_AGE_MS).toISOString();
 const {data,error}=await admin.from('crm_lead_intakes')
  .select('id,account_id,channel,created_at,contact_email,contact_name,product,detail')
  .eq('channel','web').gte('created_at',old).lte('created_at',recent)
  .order('created_at',{ascending:true}).limit(250);
 if(error)throw Error('FOLLOWUP_INTAKE_UNAVAILABLE');
 const seen=new Set<string>();
 for(const item of (data??[]) as FollowupCandidate[]){
  result.scanned++;
  if(result.queued>=FOLLOWUP_BATCH_LIMIT)break;
  const email=(item.contact_email??'').toLowerCase();
  if(!email||seen.has(email))continue;
  seen.add(email);
  if(followupStatus(item,'lead',now.getTime())!=='eligible')continue;
  const stage=await admin.from('crm_accounts').select('stage').eq('id',item.account_id).maybeSingle();
  if(stage.error){result.errors++;continue;}
  if(followupStatus(item,stage.data?.stage??null,now.getTime())!=='eligible'){result.not_open++;continue;}
  result.eligible++;
  const key=followupDedupe(email,secret);
  // Idempotency is ultimately enforced by the unique outbox dedupe key.
  const [existing,suppressed]=await Promise.all([
    admin.from('notification_outbox').select('id').eq('dedupe_key',key).maybeSingle(),
    admin.from('notification_suppressions').select('id').eq('email',email).is('lifted_at',null).limit(1).maybeSingle(),
  ]);
  if(existing.error||suppressed.error){result.errors++;continue;}
  if(existing.data){result.already_queued++;continue;}
  if(suppressed.data){result.blocked++;continue;}
  let msg:{subject:string;text:string};
  try{msg=followupMessage(item,app,secret);}catch{result.errors++;continue;}
  const queued=await admin.rpc('notify_email',{
   p_dedupe:key,p_template:'crm.lead_followup',p_category:'operations',p_user:null,
   p_email:email,p_sender:sender,p_subject:msg.subject,p_body:msg.text,
  });
  if(queued.error){result.errors++;continue;}
  result.queued++;
 }
 return {state:'checked' as const,...result,hasMore:(data?.length??0)===250};
}
