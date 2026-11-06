import 'server-only';
import {createAdminSupabase} from './admin';
import {FOLLOWUP_BATCH_LIMIT,FOLLOWUP_MIN_AGE_MS,FOLLOWUP_MAX_AGE_MS,followupStatus,followupReady,followupSendAllowed,followupMessage,followupDedupe,type FollowupCandidate} from './organic-followup';

type Admin=ReturnType<typeof createAdminSupabase>;
type Counters={scanned:number;eligible:number;wouldQueue:number;queued:number;already_queued:number;blocked:number;not_open:number;errors:number};

/** Called by the protected daily cron, never by the public request.
 * A single follow-up lifetime per address, only with explicit marketing opt-in.
 * Queuing is NOT provider sending or delivery confirmation. */
export async function runOrganicFollowups(admin:Admin=createAdminSupabase(),now=new Date()){
 if(!followupReady(process.env))return {state:'disabled' as const};
 const secret=process.env.GARCILOGA_LEAD_FOLLOWUP_SECRET!;
 const app=process.env.NEXT_PUBLIC_APP_URL!;
 const sender=process.env.GARCILOGA_LEAD_FOLLOWUP_FROM!;
 const maySend=followupSendAllowed(process.env);
 const result:Counters={scanned:0,eligible:0,wouldQueue:0,queued:0,already_queued:0,blocked:0,not_open:0,errors:0};
 const old=new Date(now.getTime()-FOLLOWUP_MAX_AGE_MS).toISOString();
 const recent=new Date(now.getTime()-FOLLOWUP_MIN_AGE_MS).toISOString();
 const {data,error}=await admin.from('crm_lead_intakes')
  .select('id,account_id,channel,created_at,contact_email,contact_name,product,detail')
  .eq('channel','web').gte('created_at',old).lte('created_at',recent)
  .order('created_at',{ascending:false}).limit(250);
 if(error)throw Error('FOLLOWUP_INTAKE_UNAVAILABLE');
 const seen=new Set<string>();
 for(const item of (data??[]) as FollowupCandidate[]){
  result.scanned++;
  if(result.queued+result.wouldQueue>=FOLLOWUP_BATCH_LIMIT)break;
  const email=(item.contact_email??'').toLowerCase();
  if(!email||seen.has(email))continue;
  if(followupStatus(item,'lead',now.getTime())!=='eligible')continue;
  const stage=await admin.from('crm_accounts').select('stage').eq('id',item.account_id).maybeSingle();
  if(stage.error){result.errors++;continue;}
  if(followupStatus(item,stage.data?.stage??null,now.getTime())!=='eligible'){result.not_open++;continue;}
  seen.add(email);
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
  if(!maySend){result.wouldQueue++;continue;}
  let msg:{subject:string;text:string};
  try{msg=followupMessage(item,app,secret);}catch{result.errors++;continue;}
  const queued=await admin.rpc('notify_email',{
   p_dedupe:key,p_template:'crm.lead_followup',p_category:'operations',p_user:null,
   p_email:email,p_sender:sender,p_subject:msg.subject,p_body:msg.text,
  });
  if(queued.error){result.errors++;continue;}
  result.queued++;
 }
 return {state:maySend?'checked' as const:'preview' as const,...result,hasMore:(data?.length??0)===250};
}


/** A signed, user-initiated preference change. Uses server-only tables,
 * preserves the other CRM metadata, and cancels queued/failed follow-ups.
 * An email already in the provider's sending phase cannot be recalled. */
export async function disableOrganicFollowups(admin:Admin,intakeId:string,now=new Date()){
 const record=await admin.from('crm_lead_intakes')
  .select('contact_email,channel').eq('id',intakeId).maybeSingle();
 if(record.error||!record.data||record.data.channel!=='web'||!record.data.contact_email)
  return {state:'not_found' as const};
 const email=record.data.contact_email.toLowerCase();
 const all=await admin.from('crm_lead_intakes')
  .select('id,detail').eq('channel','web').eq('contact_email',email).order('created_at',{ascending:false}).limit(501);
 if(all.error)throw Error('PREFERENCE_LOOKUP_FAILED');
 // Fail closed on incomplete pagination; never promise a global opt-out if incomplete.
 if((all.data?.length??0)>500)throw Error('PREFERENCE_PAGE_LIMIT');
 let changed=0;
 for(const row of all.data??[]){
  // Read-modify-write CAS prevents a near-simultaneous confirmation, demo
  // coordination change or other CRM update from being silently overwritten.
  let current=row.detail&&typeof row.detail==='object'&&!Array.isArray(row.detail)
   ? row.detail as Record<string,unknown>:{};
  let saved=false;
  for(let attempt=0;attempt<3;attempt++){
   if(current.marketing_opt_in===false){saved=true;break;}
   const updated=await admin.from('crm_lead_intakes')
    .update({detail:{...current,marketing_opt_in:false,marketing_opt_out_at:now.toISOString(),marketing_opt_out_source:'self_service'}})
    .eq('id',row.id).eq('contact_email',email)
    .eq('detail',JSON.stringify(current))
    .select('id').maybeSingle();
   if(updated.error)throw Error('PREFERENCE_UPDATE_FAILED');
   if(updated.data){changed++;saved=true;break;}
   const fresh=await admin.from('crm_lead_intakes')
    .select('detail').eq('id',row.id).eq('contact_email',email).maybeSingle();
   if(fresh.error||!fresh.data)throw Error('PREFERENCE_CONFLICT');
   current=fresh.data.detail&&typeof fresh.data.detail==='object'&&!Array.isArray(fresh.data.detail)
    ? fresh.data.detail as Record<string,unknown>:{};
  }
  if(!saved)throw Error('PREFERENCE_CONFLICT');
 }
 const secret=process.env.GARCILOGA_LEAD_FOLLOWUP_SECRET;
 if(secret&&secret.length>=32){
  const key=followupDedupe(email,secret);
  const cancel=await admin.from('notification_outbox')
   .update({state:'suppressed',updated_at:now.toISOString()})
   .eq('dedupe_key',key).in('state',['queued','failed']);
  if(cancel.error)throw Error('FOLLOWUP_CANCEL_FAILED');
 }
 return {state:'updated' as const,changed};
}
