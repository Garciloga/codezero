'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {opsContext,errorCode,type OpsContext} from '../../../../lib/business-operations/server';
import {loadPulse} from '../../../../lib/business-operations/queries';
import {parseWorkflowSteps,parseOnboardingTasks,parseList,coverageRisks,LINKABLE_MILESTONES} from '../../../../lib/business-operations/domain.mjs';
import {isUuid} from '../../../../lib/workspace-sandbox';

const str=(f:FormData,k:string,max=4000)=>{const v=f.get(k);return typeof v==='string'?v.trim().slice(0,max):'';};
const opt=(f:FormData,k:string,max=4000)=>str(f,k,max)||null;
const uuidOrNull=(f:FormData,k:string)=>{const v=str(f,k,64);return isUuid(v)?v:null;};
const uuids=(f:FormData,k:string)=>f.getAll(k).filter((v):v is string=>typeof v==='string'&&isUuid(v)).slice(0,20);
const dateTs=(f:FormData,k:string)=>{const v=str(f,k,32);return /^\d{4}-\d{2}-\d{2}$/.test(v)?v+'T18:00:00Z':null;};
const dateOnly=(f:FormData,k:string)=>{const v=str(f,k,32);return /^\d{4}-\d{2}-\d{2}$/.test(v)?v:null;};
const posKey=(f:FormData,k:string)=>{const v=str(f,k,64).toLowerCase();return /^[a-z0-9_-]{2,64}$/.test(v)?v:null;};

/** Envoltura común: contexto autorizado en servidor, ruta de regreso confinada al módulo, errores → código. */
async function run(f:FormData,fn:(c:OpsContext,f:FormData)=>Promise<string|void>){
 const org=str(f,'org',64);
 const c=await opsContext(org);
 if(!c)redirect('/');
 const root=`/business/operations/${c.ctx.organizationId}`;
 let back=str(f,'back',300);if(!back.startsWith(root)||back.includes('//')||back.includes('..'))back=root;
 let target=back,code:string|null=null;
 try{const next=await fn(c,f);if(next)target=root+next;}
 catch(e){code=e instanceof Error&&/^[A-Z_]+$/.test(e.message)?e.message:errorCode(e);}
 revalidatePath(root,'layout');
 const sep=target.includes('?')?'&':'?';
 redirect(target.split(/[?#]/)[0]+sep+(code?'error='+code:'ok=1'));
}
const must=<T,>(r:{error:unknown;data?:T})=>{if(r.error)throw Error(errorCode(r.error));return r.data as T;};

// ───── Handoff
export async function createHandoff(f:FormData){await run(f,async c=>{
 const row=must(await c.supabase.from('business_ops_handoffs').insert({organization_id:c.ctx.organizationId,title:str(f,'title',160),client_ref:opt(f,'client_ref',160),from_department:opt(f,'from_department',80),to_department:opt(f,'to_department',80),from_user:uuidOrNull(f,'from_user')??c.ctx.actorId,to_user:uuidOrNull(f,'to_user'),history_summary:str(f,'history_summary',8000),due_at:dateTs(f,'due_at')}).select('id').single()) as {id:string};
 return `/handoff/${row.id}`;
});}
export async function handoffTransition(f:FormData){await run(f,async c=>{
 const id=uuidOrNull(f,'id'),status=str(f,'status',20);if(!id)throw Error('NOT_FOUND');
 const r=must(await c.supabase.from('business_ops_handoffs').update({status,response_note:opt(f,'response_note',2000)}).eq('id',id).eq('organization_id',c.ctx.organizationId).select('id')) as unknown[];
 if(!r.length)throw Error('FORBIDDEN');
});}
export async function addHandoffItem(f:FormData){await run(f,async c=>{
 const kind=str(f,'kind',20);if(!['history','commitment','checklist'].includes(kind))throw Error('INVALID_INPUT');
 must(await c.supabase.from('business_ops_handoff_items').insert({organization_id:c.ctx.organizationId,handoff_id:uuidOrNull(f,'handoff_id'),kind,label:str(f,'label',300),detail:opt(f,'detail',2000),due_at:dateTs(f,'due_at')}));
});}
export async function toggleHandoffItem(f:FormData){await run(f,async c=>{
 const r=must(await c.supabase.from('business_ops_handoff_items').update({done:str(f,'done')==='1'}).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId).select('id')) as unknown[];
 if(!r.length)throw Error('FORBIDDEN');
});}
export async function removeHandoffItem(f:FormData){await run(f,async c=>{
 must(await c.supabase.from('business_ops_handoff_items').delete().eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId));
});}

// ───── Comentarios y notificaciones
export async function addComment(f:FormData){await run(f,async c=>{
 const type=str(f,'resource_type',20);if(!['handoff','task','article','onboarding'].includes(type))throw Error('INVALID_INPUT');
 must(await c.supabase.from('business_ops_comments').insert({organization_id:c.ctx.organizationId,resource_type:type,resource_id:uuidOrNull(f,'resource_id'),body:str(f,'body',4000),author_id:c.ctx.actorId}));
});}
export async function markNotificationRead(f:FormData){await run(f,async c=>{
 must(await c.supabase.from('business_ops_notifications').update({read_at:new Date().toISOString()}).eq('id',uuidOrNull(f,'id')??'').eq('recipient_id',c.ctx.actorId));
});}
export async function scanAlerts(f:FormData){await run(f,async c=>{must(await c.supabase.rpc('business_ops_scan_alerts',{p_org:c.ctx.organizationId}));});}

// ───── Operations
export async function createWorkflowTemplate(f:FormData){await run(f,async c=>{
 const steps=parseWorkflowSteps(str(f,'steps',20000));
 must(await c.supabase.from('business_ops_workflow_templates').insert({organization_id:c.ctx.organizationId,name:str(f,'name',120),description:opt(f,'description',2000),steps}));
});}
export async function startWorkflow(f:FormData){await run(f,async c=>{
 const id=must(await c.supabase.rpc('business_ops_start_workflow',{p_org:c.ctx.organizationId,p_template:uuidOrNull(f,'template_id'),p_name:str(f,'name',160),p_owner:uuidOrNull(f,'owner_id')??c.ctx.actorId,p_start:dateOnly(f,'start')??new Date().toISOString().slice(0,10)})) as string;
 return `/processes/${id}`;
});}
export async function createTask(f:FormData){await run(f,async c=>{
 must(await c.supabase.from('business_ops_tasks').insert({organization_id:c.ctx.organizationId,workflow_id:uuidOrNull(f,'workflow_id'),parent_id:uuidOrNull(f,'parent_id'),title:str(f,'title',200),description:opt(f,'description',4000),assignee_id:uuidOrNull(f,'assignee_id')??(c.lead?null:c.ctx.actorId),priority:str(f,'priority',10)||'normal',due_at:dateTs(f,'due_at'),requires_approval:str(f,'requires_approval')==='on',depends_on:uuids(f,'depends_on')}));
});}
export async function taskTransition(f:FormData){await run(f,async c=>{
 const patch:Record<string,unknown>={status:str(f,'status',20)};
 if(patch.status==='blocked')patch.blocked_reason=str(f,'blocked_reason',500);
 const r=must(await c.supabase.from('business_ops_tasks').update(patch).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId).select('id')) as unknown[];
 if(!r.length)throw Error('FORBIDDEN');
});}
/** Redistribución autorizada: sólo líderes (RLS + trigger), queda en auditoría y notifica a la persona. */
export async function reassignTask(f:FormData){await run(f,async c=>{
 if(!c.lead)throw Error('FORBIDDEN');
 const id=uuidOrNull(f,'id'),to=uuidOrNull(f,'assignee_id');if(!id||!to)throw Error('INVALID_INPUT');
 must(await c.supabase.from('business_ops_tasks').update({assignee_id:to}).eq('id',id).eq('organization_id',c.ctx.organizationId));
 const reason=opt(f,'reason',500);
 if(reason)must(await c.supabase.from('business_ops_comments').insert({organization_id:c.ctx.organizationId,resource_type:'task',resource_id:id,body:'Redistribución: '+reason,author_id:c.ctx.actorId}));
});}
export async function cancelWorkflow(f:FormData){await run(f,async c=>{
 must(await c.supabase.from('business_ops_workflows').update({status:'cancelled'}).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId));
});}

// ───── Knowledge
function articleFields(f:FormData){
 const kind=str(f,'kind',20);
 return {kind:['procedure','article','guide'].includes(kind)?kind:'article',title:str(f,'title',200),body:str(f,'body',60000),department:opt(f,'department',80),position_key:posKey(f,'position_key'),visibility:str(f,'visibility',20)==='leads'?'leads':'organization',review_due_at:dateOnly(f,'review_due_at'),related_article_ids:uuids(f,'related_article_ids'),workflow_template_ids:uuids(f,'workflow_template_ids')};
}
export async function createArticle(f:FormData){await run(f,async c=>{
 const row=must(await c.supabase.from('business_ops_articles').insert({organization_id:c.ctx.organizationId,...articleFields(f)}).select('id').single()) as {id:string};
 return `/knowledge/${row.id}`;
});}
export async function updateArticle(f:FormData){await run(f,async c=>{
 const r=must(await c.supabase.from('business_ops_articles').update(articleFields(f)).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId).select('id')) as unknown[];
 if(!r.length)throw Error('FORBIDDEN');
});}
export async function articleTransition(f:FormData){await run(f,async c=>{
 const r=must(await c.supabase.from('business_ops_articles').update({status:str(f,'status',20)}).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId).select('id')) as unknown[];
 if(!r.length)throw Error('FORBIDDEN');
});}

// ───── Onboarding
export async function createOnboardingTemplate(f:FormData){await run(f,async c=>{
 must(await c.supabase.from('business_ops_onboarding_templates').insert({organization_id:c.ctx.organizationId,name:str(f,'name',120),position_key:posKey(f,'position_key'),tasks:parseOnboardingTasks(str(f,'tasks',20000))}));
});}
export async function startOnboarding(f:FormData){await run(f,async c=>{
 const id=must(await c.supabase.rpc('business_ops_start_onboarding',{p_org:c.ctx.organizationId,p_employee:uuidOrNull(f,'employee_id'),p_template:uuidOrNull(f,'template_id'),p_start:dateOnly(f,'start')??new Date().toISOString().slice(0,10),p_hr:uuidOrNull(f,'hr_owner_id'),p_it:uuidOrNull(f,'it_owner_id'),p_manager:uuidOrNull(f,'manager_id')})) as string;
 return `/onboarding/${id}`;
});}
export async function toggleOnboardingTask(f:FormData){await run(f,async c=>{
 const r=must(await c.supabase.from('business_ops_onboarding_tasks').update({done_at:str(f,'done')==='1'?new Date().toISOString():null}).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId).select('id')) as unknown[];
 if(!r.length)throw Error('FORBIDDEN');
});}
/** Enlaza (o desenlaza) una tarea con un hito 30/60/90 de Personas. Sólo líderes; la BD valida fase y duplicados. */
export async function linkOnboardingMilestone(f:FormData){await run(f,async c=>{
 if(!c.lead)throw Error('FORBIDDEN');
 const key=str(f,'milestone_key',60);if(key&&!LINKABLE_MILESTONES.includes(key))throw Error('INVALID_MILESTONE');
 const r=must(await c.supabase.from('business_ops_onboarding_tasks').update({milestone_key:key||null}).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId).select('id')) as unknown[];
 if(!r.length)throw Error('FORBIDDEN');
});}
export async function onboardingStatus(f:FormData){await run(f,async c=>{
 const status=str(f,'status',20);if(!['completed','cancelled'].includes(status))throw Error('INVALID_INPUT');
 must(await c.supabase.from('business_ops_onboardings').update({status,confirmation_note:opt(f,'confirmation_note',1000)}).eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId));
});}

// ───── Coverage
export async function saveCriticalRole(f:FormData){await run(f,async c=>{
 const crit=str(f,'criticality',10);
 const row={organization_id:c.ctx.organizationId,name:str(f,'name',120),department:opt(f,'department',80),position_key:posKey(f,'position_key'),criticality:['low','medium','high'].includes(crit)?crit:'medium',holder_id:uuidOrNull(f,'holder_id'),backup_ids:uuids(f,'backup_ids'),competencies:parseList(str(f,'competencies',3000)),processes:parseList(str(f,'processes',3000)),substitution_plan:opt(f,'substitution_plan',4000),knowledge_article_ids:uuids(f,'knowledge_article_ids'),last_reviewed_at:new Date().toISOString()};
 const id=uuidOrNull(f,'id');
 if(id)must(await c.supabase.from('business_ops_critical_roles').update(row).eq('id',id).eq('organization_id',c.ctx.organizationId));
 else must(await c.supabase.from('business_ops_critical_roles').insert(row));
});}
export async function deleteCriticalRole(f:FormData){await run(f,async c=>{must(await c.supabase.from('business_ops_critical_roles').delete().eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId));});}
export async function recordAbsence(f:FormData){await run(f,async c=>{
 const kind=str(f,'kind',20);
 must(await c.supabase.from('business_ops_absences').insert({organization_id:c.ctx.organizationId,user_id:uuidOrNull(f,'user_id')??c.ctx.actorId,starts_on:dateOnly(f,'starts_on'),ends_on:dateOnly(f,'ends_on'),kind:['planned','unplanned','training','other'].includes(kind)?kind:'other'}));
});}
export async function deleteAbsence(f:FormData){await run(f,async c=>{must(await c.supabase.from('business_ops_absences').delete().eq('id',uuidOrNull(f,'id')??'').eq('organization_id',c.ctx.organizationId));});}
/** Evalúa todos los puestos críticos y registra riesgos (deduplicados por día en BD). */
export async function evaluateCoverage(f:FormData){await run(f,async c=>{
 if(!c.lead)throw Error('FORBIDDEN');
 const [roles,abs]=await Promise.all([c.supabase.from('business_ops_critical_roles').select('*').eq('organization_id',c.ctx.organizationId),c.supabase.from('business_ops_absences').select('user_id,starts_on,ends_on').eq('organization_id',c.ctx.organizationId)]);
 for(const role of must(roles) as any[])for(const reason of coverageRisks(role,{absences:must(abs) as any[]}))
  must(await c.supabase.rpc('business_ops_record_coverage_risk',{p_org:c.ctx.organizationId,p_role:role.id,p_reason:reason}));
});}

// ───── Team Pulse
/** El corte se calcula en servidor desde la BD; el cliente no envía cifras. */
export async function takePulseSnapshot(f:FormData){await run(f,async c=>{
 if(!c.lead)throw Error('FORBIDDEN');
 const {pulse}=await loadPulse(c);
 const {open,overdue,blocked,load,members,absent,compliance}=pulse.totals;
 must(await c.supabase.from('business_ops_pulse_snapshots').insert({organization_id:c.ctx.organizationId,taken_by:c.ctx.actorId,metrics:{open,overdue,blocked,load,members,absent,compliance,alerts:pulse.alerts.length}}));
});}
export async function savePulseSettings(f:FormData){await run(f,async c=>{
 must(await c.supabase.from('business_ops_settings').upsert({organization_id:c.ctx.organizationId,overload_threshold:Math.min(200,Math.max(1,Number(str(f,'overload_threshold',4))||12)),due_soon_days:Math.min(30,Math.max(1,Number(str(f,'due_soon_days',3))||3)),updated_at:new Date().toISOString()}));
});}
