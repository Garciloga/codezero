import 'server-only';
import {createAdminSupabase} from '../admin';
import {growthAdvancedEnabled} from './advanced-feature';
import {queueNotificationEmail} from '../notification-email-server';
import {notificationEmailEnabled} from '../notification-email-policy.mjs';
/** Idempotent daily in-app reminders. Independent opt-out enforced by notify_in_app.
 * Email is enqueued only behind a separate explicit approval flag and the existing consent gate; never contacts revoked assignments.
 */
export async function dispatchDueTrainingCampaigns(){
 if(!growthAdvancedEnabled())return {checked:0,dispatched:0,notices:0,emailsQueued:0,disabled:true};
 const admin=createAdminSupabase();
 // Atomically claim a bounded batch before any external side effect. Two cron workers
 // must never process the same scheduled campaign concurrently. Expired claims can
 // be recovered after 15 minutes; in-app and email outbox keys stay idempotent.
 const due=await admin.rpc('claim_suite_training_campaigns',{p_limit:15});
 if(due.error||!Array.isArray(due.data))throw Error('CAMPAIGN_CLAIM_FAILED');
 let count=0,notices=0,emailsQueued=0;
 for(const item of due.data??[]){
  const ids=[...new Set((item.recipient_ids??[]) as string[])].slice(0,50);
  const [members,assignments]=await Promise.all([
   admin.from('organization_memberships').select('user_id').eq('organization_id',item.organization_id).eq('active',true).in('user_id',ids),
   admin.from('organization_course_assignments').select('user_id').eq('organization_id',item.organization_id)
    .eq('course_id',item.course_id).is('revoked_at',null).in('user_id',ids)
  ]);
  if(members.error||assignments.error)throw Error('CAMPAIGN_SCOPE_UNAVAILABLE');
  const valid=new Set((members.data??[]).map(x=>x.user_id));
  const assigned=new Set((assignments.data??[]).map(x=>x.user_id));
  const results:Array<{organization_id:string;campaign_id:string;recipient_id:string;decision:string;email_queued:boolean}>=[];
  for(const id of ids.filter(id=>!valid.has(id)||!assigned.has(id))){
   results.push({organization_id:item.organization_id,campaign_id:item.id,recipient_id:id,
    decision:'not_eligible',email_queued:false});
  }
  for(const id of ids.filter(id=>valid.has(id)&&assigned.has(id))){
   const r=await admin.rpc('notify_in_app',{
    p_user:id,p_dedupe:'suite-training-campaign:'+item.id+':scheduled',
    p_category:'assignment',p_title:'Formación asignada: '+item.title,
    p_href:'/role-training'
   });
   if(r.error)throw Error('CAMPAIGN_NOTIFY_FAILED');
   if(r.data)notices++;
   let emailQueued=false;
   // Email is a separate approval gate, not a claim that a message was delivered.
   if(process.env.CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH==='1'&&notificationEmailEnabled()){
    const status=await queueNotificationEmail(id,'assignment','suite-campaign:'+item.id,{organizationId:item.organization_id});
    if(status==='unavailable'||status==='invalid')throw Error('CAMPAIGN_EMAIL_QUEUE_FAILED');
    if(status==='queued'){emailsQueued++;emailQueued=true;}
   }
   results.push({organization_id:item.organization_id,campaign_id:item.id,recipient_id:id,
    decision:r.data?'internal_created':'not_created_or_suppressed',email_queued:emailQueued});
  }
  // A processing attempt is not proof of push or email delivery. First write wins
  // on repeated cron invocations; no recipients' progress is inferred from a send.
  if(results.length){
   const recorded=await admin.from('suite_training_campaign_results').upsert(results,{
    onConflict:'campaign_id,recipient_id',ignoreDuplicates:true
   });
   if(recorded.error)throw Error('CAMPAIGN_RESULTS_WRITE_FAILED');
  }
  const updated=await admin.from('suite_training_campaigns').update({state:'dispatched',dispatched_at:new Date().toISOString(),updated_at:new Date().toISOString()})
   .eq('id',item.id).eq('state','processing')
   .eq('processing_started_at',item.processing_started_at).select('id').maybeSingle();
  if(updated.error)throw Error('CAMPAIGN_WRITE_FAILED');
  if(updated.data)count++;
 }
 return {checked:(due.data??[]).length,dispatched:count,notices,emailsQueued,disabled:false};
}
