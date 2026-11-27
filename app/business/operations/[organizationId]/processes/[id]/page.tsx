import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireOps,directory,nameOf} from '../../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../../lib/business-operations/i18n';
import {complianceRate} from '../../../../../../lib/business-operations/domain.mjs';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {Shell,Card,Kpi,Hidden,MemberSelect,Pill,base,s,fmtDate} from '../../ui';
import {Comments,Audit} from '../../blocks';
import {TaskList,type TaskRow} from '../task-list';
import {createTask,cancelWorkflow} from '../../actions';
import { Button, Checkbox, TextField } from "../../../../../ui";

type Props={params:Promise<{organizationId:string;id:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export default async function WorkflowPage({params,searchParams}:Props){
 const {organizationId,id}=await params;if(!isUuid(id))notFound();
 const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId;const sp=await searchParams;
 const [members,wr,tr]=await Promise.all([directory(c),c.supabase.from('business_ops_workflows').select('*').eq('id',id).eq('organization_id',org).maybeSingle(),
  c.supabase.from('business_ops_tasks').select('id,title,description,status,priority,assignee_id,created_by,due_at,requires_approval,depends_on,parent_id,blocked_reason,escalation_level,workflow_id,approved_by,completed_at').eq('workflow_id',id).order('created_at')]);
 const w=wr.data;if(!w)notFound();
 const tasks=(tr.data??[]) as (TaskRow&{completed_at:string|null})[];
 const ordered=tasks.filter(x=>!x.parent_id).flatMap(x=>[x,...tasks.filter(y=>y.parent_id===x.id)]);
 const done=tasks.filter(x=>x.status==='done').length,rate=complianceRate(tasks);
 const back=`${base(org)}/processes/${id}`;const focus=typeof sp.task==='string'&&tasks.some(x=>x.id===sp.task)?sp.task:null;
 return <Shell org={org} company={c.companyName} active="processes" t={t} title={w.name} search={sp}>
  <p><Link href={base(org)+'/processes'}>← {t('common.back')}</Link></p>
  <div className={s.grid}><Kpi value={<Pill value={w.status} t={t}/>} label={'Dueño: '+nameOf(members,w.owner_id)}/><Kpi value={`${done}/${tasks.length}`} label="Tareas completadas"/>
   <Kpi value={rate===null?'—':rate+'%'} label="Cumplimiento en plazo"/><Kpi value={fmtDate(w.completed_at,c.ctx.locale)} label="Cierre"/></div>
  <div className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={tasks.length?Math.round(done/tasks.length*100):0} aria-label="Avance del proceso"><span style={{width:(tasks.length?done/tasks.length*100:0)+'%'}}/></div>
  <div className={s.two}>
   <div style={{display:'grid',gap:16}}>
    <Card title="Tareas y subtareas" id="tasks"><TaskList c={c} tasks={ordered} all={tasks} members={members} back={back} t={t} detailBase={back}/></Card>
    {focus&&<Comments c={c} type="task" id={focus} members={members} back={back+'?task='+focus} t={t}/>}
    <Audit c={c} resourceIds={[id,...tasks.map(x=>x.id)]} members={members} t={t}/>
   </div>
   {c.lead&&w.status==='active'&&<div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title="Agregar tarea o subtarea" id="add">
     <form className={s.form} action={createTask}><Hidden org={org} back={back} extra={{workflow_id:id}}/>
      <TextField label="Título" name="title" maxLength={200} minLength={2} isRequired />
      <label>Subtarea de<select name="parent_id" defaultValue=""><option value="">— (tarea principal)</option>{tasks.filter(x=>!x.parent_id).map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
      <MemberSelect name="assignee_id" members={members} label={t('common.owner')} t={t}/>
      <label>Prioridad<select name="priority" defaultValue="normal">{['low','normal','high','critical'].map(p=><option key={p} value={p}>{t('priority.'+p)}</option>)}</select></label>
      <label>{t('common.due')}<input type="date" name="due_at"/></label>
      <label>Dependencias<select name="depends_on" multiple size={Math.min(6,Math.max(2,tasks.length))}>{tasks.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
      <Checkbox className={s.inline} name="requires_approval">Requiere aprobación</Checkbox>
      <Button type="submit">{t('common.create')}</Button></form>
    </Card>
    <Card title="Cancelar proceso" id="cancel"><form action={cancelWorkflow}><Hidden org={org} back={back} extra={{id}}/><button className={`${s.btn} ${s.danger}`}>{t('action.cancelled')}</button></form></Card>
   </div>}
  </div>
 </Shell>;
}
