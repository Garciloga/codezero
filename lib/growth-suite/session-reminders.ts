import 'server-only';
import {createAdminSupabase} from '../admin';
import {growthAdvancedEnabled} from './advanced-feature';

/** A single protected daily cron, never email, never notifications to unconsenting pairs.
 * notify_in_app deduplicates by (user_id,dedupe_key) and respects notice preferences.
 * Production stays disabled until the suite schema is installed and QA authenticated.
 */
export async function dispatchDevelopmentSessionReminders(now=new Date()){
 if(!growthAdvancedEnabled())return {checked:0,notices:0,disabled:true};
 const admin=createAdminSupabase();
 const horizon=new Date(now.getTime()+48*3600000).toISOString(),start=now.toISOString();
 const [one,mentor]=await Promise.all([
  admin.from('suite_one_on_ones').select('id,organization_id,employee_id,manager_id,starts_at')
   .eq('status','accepted').gte('starts_at',start).lte('starts_at',horizon)
   .order('starts_at',{ascending:true}).limit(60),
  admin.from('suite_mentoring_sessions').select('id,organization_id,pair_id,scheduled_at')
   .eq('state','accepted').gte('scheduled_at',start).lte('scheduled_at',horizon)
   .order('scheduled_at',{ascending:true}).limit(60)
 ]);
 if(one.error||mentor.error)throw Error('SESSION_REMINDER_READ_FAILED');
 let checked=0,notices=0;
 for(const m of one.data??[]){
  checked++;
  const statuses=await admin.from('organization_memberships').select('user_id,reports_to')
   .eq('organization_id',m.organization_id).eq('active',true)
   .in('user_id',[m.employee_id,m.manager_id]);
  if(statuses.error)throw Error('SESSION_MEMBER_CHECK_FAILED');
  const employee=(statuses.data??[]).find(x=>x.user_id===m.employee_id);
  const manager=(statuses.data??[]).find(x=>x.user_id===m.manager_id);
  if(!employee||!manager||employee.reports_to!==m.manager_id)continue;
  for(const id of [m.employee_id,m.manager_id]){
   const r=await admin.rpc('notify_in_app',{
    p_user:id,p_dedupe:'suite:one-on-one:'+m.id+':reminder',
    p_category:'message',p_title:'Tienes una conversación de desarrollo programada',
    p_href:'/teams/'+m.organization_id+'/one-on-ones'
   });
   if(r.error)throw Error('ONE_ON_ONE_REMINDER_FAILED');
   if(r.data)notices++;
  }
 }
 for(const m of mentor.data??[]){
  checked++;
  const pair=await admin.from('mentoring_pairs')
   .select('mentor_id,mentee_id,mentor_accepted_at,mentee_accepted_at,ended_at')
   .eq('id',m.pair_id).eq('organization_id',m.organization_id).maybeSingle();
  if(pair.error)throw Error('MENTOR_PAIR_READ_FAILED');
  const p=pair.data;
  if(!p||!p.mentor_accepted_at||!p.mentee_accepted_at||p.ended_at||p.mentor_id===p.mentee_id)continue;
  const members=await admin.from('organization_memberships').select('user_id')
   .eq('organization_id',m.organization_id).eq('active',true)
   .in('user_id',[p.mentor_id,p.mentee_id]);
  if(members.error)throw Error('MENTOR_MEMBER_CHECK_FAILED');
  if(new Set((members.data??[]).map(x=>x.user_id)).size!==2)continue;
  for(const id of [p.mentor_id,p.mentee_id]){
   const r=await admin.rpc('notify_in_app',{
    p_user:id,p_dedupe:'suite:mentoring-session:'+m.id+':reminder',
    p_category:'mentoring',p_title:'Tienes una sesión de mentoría programada',
    p_href:'/teams/'+m.organization_id+'/mentoring-sessions'
   });
   if(r.error)throw Error('MENTOR_SESSION_REMINDER_FAILED');
   if(r.data)notices++;
  }
 }
 return {checked,notices,disabled:false};
}
