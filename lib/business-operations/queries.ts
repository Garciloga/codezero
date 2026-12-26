import 'server-only';
import {directory,type OpsContext} from './server';
import {computePulse} from './domain.mjs';

export async function opsSettings(c:OpsContext){
 const {data}=await c.supabase.from('business_ops_settings').select('overload_threshold,due_soon_days').eq('organization_id',c.ctx.organizationId).maybeSingle();
 return {overload_threshold:data?.overload_threshold??12,due_soon_days:data?.due_soon_days??3,configured:Boolean(data)};
}
const ok=<T,>(r:{data:T|null;error:unknown})=>{if(r.error)throw Error('UNAVAILABLE');return (r.data??[]) as T;};

/** Team Pulse con datos observados del módulo (lecturas con RLS del líder). */
export async function loadPulse(c:OpsContext){
 const org=c.ctx.organizationId;
 const [members,settings,tasks,handoffs,obTasks,absences]=await Promise.all([
  directory(c),opsSettings(c),
  c.supabase.from('business_ops_tasks').select('id,title,assignee_id,status,priority,due_at,completed_at,workflow_id').eq('organization_id',org).limit(5000).then(ok),
  c.supabase.from('business_ops_handoffs').select('id,to_user,status').eq('organization_id',org).limit(2000).then(ok),
  c.supabase.from('business_ops_onboarding_tasks').select('id,owner_id,done_at').eq('organization_id',org).limit(5000).then(ok),
  c.supabase.from('business_ops_absences').select('user_id,starts_on,ends_on').eq('organization_id',org).limit(2000).then(ok),
 ]);
 const pulse=computePulse({members,tasks:tasks as any[],handoffs:handoffs as any[],onboardingTasks:obTasks as any[],absences:absences as any[],threshold:settings.overload_threshold});
 return {pulse,members,settings,tasks:tasks as any[],hasData:(tasks as any[]).length+(handoffs as any[]).length+(obTasks as any[]).length>0};
}
