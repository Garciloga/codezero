import 'server-only';
import {createAdminSupabase} from '../admin';
import {growthAdvancedEnabled} from './advanced-feature';
import {queueNotificationEmail} from '../notification-email-server';
import {notificationEmailEnabled} from '../notification-email-policy.mjs';
/** Idempotent daily in-app reminders. Independent opt-out enforced by notify_in_app.
 * Email is enqueued only behind a separate explicit approval flag and the existing consent gate; never contacts revoked assignments.
 */
export async function dispatchDueTrainingCampaigns(now=new Date()){
 if(!growthAdvancedEnabled())return {checked:0,dispatched:0,notices:0,emailsQueued:0,disabled:true};
 const admin=createAdminSupabase();
 const due=await admin.from('suite_training_campaigns')
  .select('id,organization_id,created_by,course_id,title,recipient_ids,starts_at,due_at,state')
  .eq('state','scheduled').lte('starts_at',now.toISOString()).order('starts_at',{ascending:true}).limit(15);
 if(due.error)throw Error('CAMPAIGN_READ_FAILED');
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
  for(const id of ids.filter(id=>valid.has(id)&&assigned.has(id))){
   const r=await admin.rpc('notify_in_app',{
    p_user:id,p_dedupe:'suite-training-campaign:'+item.id+':scheduled',
    p_category:'assignment',p_title:'Formación asignada: '+item.title,
    p_href:'/role-training'
   });
   if(r.error)throw Error('CAMPAIGN_NOTIFY_FAILED');
   if(r.data)notices++;
   // Respect explicit opt-in, verified email and recipient suppressions in the existing email outbox.
   if(process.env.CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH==='1'&&notificationEmailEnabled()){
    const status=await queueNotificationEmail(id,'assignment','suite-campaign:'+item.id,{organizationId:item.organization_id});
    if(status==='unavailable'||status==='invalid')throw Error('CAMPAIGN_EMAIL_QUEUE_FAILED');
    if(status==='queued')emailsQueued++;
   }
  }
  const updated=await admin.from('suite_training_campaigns').update({state:'dispatched',dispatched_at:new Date().toISOString(),updated_at:new Date().toISOString()})
   .eq('id',item.id).eq('state','scheduled').select('id').maybeSingle();
  if(updated.error)throw Error('CAMPAIGN_WRITE_FAILED');
  if(updated.data)count++;
 }
 return {checked:(due.data??[]).length,dispatched:count,notices,emailsQueued,disabled:false};
}
