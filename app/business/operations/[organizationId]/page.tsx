import Link from 'next/link';
import {requireOps} from '../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../lib/business-operations/i18n';
import {deadlineState,articleFreshness} from '../../../../lib/business-operations/domain.mjs';
import {Shell,Card,Kpi,Empty,Hidden,base,s,fmtDate} from './ui';
import {markNotificationRead,scanAlerts} from './actions';
import { Button } from "../../../ui";

type Props={params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
const LINK:Record<string,string>={handoff:'handoff',article:'knowledge',onboarding:'onboarding'};

export default async function OpsHome({params,searchParams}:Props){
 const {organizationId}=await params;const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId,me=c.ctx.actorId;
 const [handoffs,tasks,articles,onboardings,notes]=await Promise.all([
  c.supabase.from('business_ops_handoffs').select('id,status,to_user,from_user,due_at').eq('organization_id',org).in('status',['draft','sent','accepted','rejected','incomplete']).limit(1000),
  c.supabase.from('business_ops_tasks').select('id,status,assignee_id,due_at,workflow_id').eq('organization_id',org).not('status','in','(done,cancelled)').limit(5000),
  c.supabase.from('business_ops_articles').select('id,status,review_due_at').eq('organization_id',org).limit(2000),
  c.supabase.from('business_ops_onboardings').select('id,status').eq('organization_id',org).eq('status','active').limit(1000),
  c.supabase.from('business_ops_notifications').select('id,kind,title,resource_type,resource_id,created_at,read_at').eq('organization_id',org).eq('recipient_id',me).is('read_at',null).order('created_at',{ascending:false}).limit(30)]);
 const failed=[handoffs,tasks,articles,onboardings,notes].some(r=>r.error);
 const myTasks=(tasks.data??[]).filter(x=>x.assignee_id===me);
 const overdue=(tasks.data??[]).filter(x=>deadlineState(x.due_at)==='overdue').length;
 const pendingReceipt=(handoffs.data??[]).filter(h=>h.to_user===me&&['sent','incomplete'].includes(h.status)).length;
 const stale=(articles.data??[]).filter(a=>articleFreshness(a)==='stale').length;
 const back=base(org);
 // La página de detalle de Operations es la del proceso, no la de la tarea; la de Onboarding, la de la incorporación.
 const noteTasks=(notes.data??[]).filter(n=>n.resource_type==='task').map(n=>n.resource_id),noteSteps=(notes.data??[]).filter(n=>n.resource_type==='onboarding_task').map(n=>n.resource_id);
 const [taskFlow,stepFlow]=await Promise.all([
  noteTasks.length?c.supabase.from('business_ops_tasks').select('id,workflow_id').eq('organization_id',org).in('id',noteTasks):null,
  noteSteps.length?c.supabase.from('business_ops_onboarding_tasks').select('id,onboarding_id').eq('organization_id',org).in('id',noteSteps):null]);
 const noteHref=(n:{resource_type:string;resource_id:string})=>{
  if(n.resource_type==='task'){const flow=taskFlow?.data?.find(x=>x.id===n.resource_id)?.workflow_id;return `${back}/processes${flow?'/'+flow:''}?task=${n.resource_id}#task-${n.resource_id}`;}
  if(n.resource_type==='onboarding_task'){const flow=stepFlow?.data?.find(x=>x.id===n.resource_id)?.onboarding_id;return `${back}/onboarding${flow?'/'+flow:''}`;}
  return `${back}/${LINK[n.resource_type]??''}/${n.resource_id}`;
 };
 return <Shell org={org} company={c.companyName} active="" t={t} title={t('nav.home')} search={await searchParams}>
  {failed&&<p role="alert" className={s.alert} data-tone="error">{t('error.UNAVAILABLE')}</p>}
  <div className={s.grid}>
   <Kpi value={pendingReceipt} label="Transferencias por recibir"/>
   <Kpi value={myTasks.length} label="Mis tareas abiertas"/>
   <Kpi value={c.lead?overdue:myTasks.filter(x=>deadlineState(x.due_at)==='overdue').length} label={c.lead?'Tareas vencidas (organización)':'Mis tareas vencidas'}/>
   <Kpi value={stale} label="Artículos por revisar (obsoletos)"/>
   <Kpi value={(onboardings.data??[]).length} label="Incorporaciones activas"/>
  </div>
  <div className={s.two}>
   <Card title={t('common.notifications')} id="notes">
    {notes.data?.length?<ul className={s.list}>{notes.data.map(n=><li key={n.id} className={s.row}>
     <div><Link href={noteHref(n)}>{n.title}</Link><div className={s.muted}>{fmtDate(n.created_at,c.ctx.locale)}</div></div>
     <form action={markNotificationRead}><Hidden org={org} back={back} extra={{id:n.id}}/><Button variant="secondary" type="submit">{t('common.markRead')}</Button></form>
    </li>)}</ul>:<Empty t={t}/>}
   </Card>
   <Card title="Módulos" id="mods">
    <ul className={s.list}>
     <li><Link href={back+'/handoff'}>Handoff</Link> <span className={s.muted}>— transferencias entre áreas y responsables</span></li>
     <li><Link href={back+'/processes'}>Operations</Link> <span className={s.muted}>— procesos, tareas y aprobaciones</span></li>
     <li><Link href={back+'/knowledge'}>Knowledge</Link> <span className={s.muted}>— procedimientos y guías</span></li>
     <li><Link href={back+'/onboarding'}>Onboarding</Link> <span className={s.muted}>— incorporación 30/60/90</span></li>
     <li><Link href={back+'/coverage'}>Coverage</Link> <span className={s.muted}>— continuidad operativa</span></li>
     {c.lead&&<li><Link href={back+'/pulse'}>Team Pulse</Link> <span className={s.muted}>— carga operativa del equipo</span></li>}
    </ul>
    {c.lead&&<form action={scanAlerts} style={{marginTop:14}}><Hidden org={org} back={back}/><Button type="submit">{t('common.scan')}</Button></form>}
   </Card>
  </div>
 </Shell>;
}
