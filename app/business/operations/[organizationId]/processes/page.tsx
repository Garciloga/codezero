import Link from 'next/link';
import {requireOps,directory,nameOf} from '../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../lib/business-operations/i18n';
import {complianceRate} from '../../../../../lib/business-operations/domain.mjs';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {Shell,Card,Kpi,Hidden,MemberSelect,Empty,Pill,base,s,fmtDate} from '../ui';
import {Comments} from '../blocks';
import {TaskList,type TaskRow} from './task-list';
import {createWorkflowTemplate,startWorkflow,createTask} from '../actions';
import { Button, Checkbox, DatePicker, Select, TextArea, TextField } from "../../../../ui";

type Props={params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export default async function ProcessesPage({params,searchParams}:Props){
 const {organizationId}=await params;const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId,me=c.ctx.actorId;
 const sp=await searchParams;const scope=sp.scope==='all'&&c.lead?'all':'mine';const focus=typeof sp.task==='string'&&isUuid(sp.task)?sp.task:null;
 const [members,tpl,wf,tk]=await Promise.all([directory(c),
  c.supabase.from('business_ops_workflow_templates').select('id,name,description,steps,active').eq('organization_id',org).order('name'),
  c.supabase.from('business_ops_workflows').select('id,name,status,owner_id,created_at,completed_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(200),
  c.supabase.from('business_ops_tasks').select('id,title,description,status,priority,assignee_id,created_by,due_at,requires_approval,depends_on,parent_id,blocked_reason,escalation_level,workflow_id,approved_by,completed_at').eq('organization_id',org).order('created_at').limit(5000)]);
 const tasks=(tk.data??[]) as (TaskRow&{completed_at:string|null})[];
 const open=tasks.filter(x=>!['done','cancelled'].includes(x.status));
 const shown=(scope==='all'?open.filter(x=>!x.workflow_id):open.filter(x=>x.assignee_id===me));
 const approvals=c.lead?open.filter(x=>x.status==='awaiting_approval'&&x.assignee_id!==me):[];
 const rate=complianceRate(tasks);const back=base(org)+'/processes';
 return <Shell org={org} company={c.companyName} active="processes" t={t} title="Garciloga Operations" search={sp}>
  {(tk.error||wf.error)&&<p role="alert" className={s.alert} data-tone="error">{t('error.UNAVAILABLE')}</p>}
  <div className={s.grid}>
   <Kpi value={open.length} label="Tareas abiertas"/><Kpi value={open.filter(x=>x.status==='blocked').length} label={t('status.blocked')}/>
   <Kpi value={open.filter(x=>x.status==='awaiting_approval').length} label={t('status.awaiting_approval')}/>
   <Kpi value={rate===null?'—':rate+'%'} label={rate===null?'Cumplimiento: sin tareas cerradas con fecha':'Cumplimiento en plazo'}/>
  </div>
  {approvals.length>0&&<Card title="Aprobaciones pendientes" id="appr"><TaskList c={c} tasks={approvals} all={tasks} members={members} back={back} t={t} detailBase={back}/></Card>}
  <div className={s.two}>
   <div style={{display:'grid',gap:16}}>
    <Card title={scope==='all'?'Tareas sueltas de la organización':'Mis tareas'} id="mine">
     {c.lead&&<p className={s.inline}><Link href={back+'?scope=mine'} aria-current={scope==='mine'?'page':undefined}>Mis tareas</Link> · <Link href={back+'?scope=all'} aria-current={scope==='all'?'page':undefined}>Sin proceso (todas)</Link></p>}
     <TaskList c={c} tasks={shown} all={tasks} members={members} back={back} t={t} detailBase={back}/>
    </Card>
    {focus&&tasks.some(x=>x.id===focus)&&<Comments c={c} type="task" id={focus} members={members} back={back+'?task='+focus} t={t}/>}
    <Card title="Procesos" id="wfs">
     {wf.data?.length?<ul className={s.list}>{wf.data.map(w=>{const ts=tasks.filter(x=>x.workflow_id===w.id),d=ts.filter(x=>x.status==='done').length;return <li key={w.id} className={s.row}>
      <div><Link href={`${back}/${w.id}`}>{w.name}</Link><div className={s.muted}>{nameOf(members,w.owner_id)} · {fmtDate(w.created_at,c.ctx.locale)} · {d}/{ts.length}</div></div><Pill value={w.status} t={t}/></li>;})}</ul>:<Empty t={t}/>}
     <p style={{marginTop:12}}><a href={`/api/business/operations/${org}/reports?module=operations`}>{t('common.report')}</a></p>
    </Card>
   </div>
   <div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title="Nueva tarea" id="nt">
     <form className={s.form} action={createTask}><Hidden org={org} back={back}/>
      <TextField label="Título" name="title" maxLength={200} minLength={2} isRequired />
      <TextArea label="Descripción" name="description" maxLength={4000} />
      {c.lead?<MemberSelect name="assignee_id" members={members} label={t('common.owner')} t={t}/>:<input type="hidden" name="assignee_id" value={me}/>}
      <Select label="Prioridad" name="priority" defaultValue="normal" options={[...['low','normal','high','critical'].map((p) => ({ id: String(p), label: String(t('priority.'+p)) }))]} />
      <DatePicker label={t('common.due')} name="due_at" />
      {c.lead&&<Checkbox className={s.inline} name="requires_approval">Requiere aprobación</Checkbox>}
      <Button type="submit">{t('common.create')}</Button></form>
    </Card>
    {c.lead&&<Card title="Iniciar proceso desde plantilla" id="start">
     {tpl.data?.filter(x=>x.active).length?<form className={s.form} action={startWorkflow}><Hidden org={org} back={back}/>
      <Select label="Plantilla" name="template_id" mark="required" options={[...tpl.data.filter(x=>x.active).map((x) => ({ id: String(x.id), label: String(`${x.name} (${(x.steps as unknown[]).length} pasos)`) }))]} />
      <TextField label="Nombre del proceso" name="name" maxLength={160} minLength={3} isRequired />
      <MemberSelect name="owner_id" members={members} label="Dueño del proceso (aprobador)" value={me} optional={false} t={t}/>
      <DatePicker label="Inicio" name="start" />
      <Button type="submit">Iniciar</Button></form>:<Empty t={t} text="Crea primero una plantilla reutilizable."/>}
    </Card>}
    {c.lead&&<Card title="Plantilla reutilizable" id="tpl">
     <form className={s.form} action={createWorkflowTemplate}><Hidden org={org} back={back}/>
      <TextField label="Nombre" name="name" maxLength={120} minLength={3} isRequired />
      <TextField label="Descripción" name="description" maxLength={2000} />
      <label>Pasos (uno por línea: <code>Título | prioridad | días | aprobación(sí) | depende de (núm.)</code>)
       <textarea name="steps" required placeholder={'Recibir documentos | normal | 0\nValidar fiscal | high | 2 | sí | 1\nAlta en ERP | normal | 3 | | 2'}/></label>
      <Button type="submit">{t('common.save')}</Button></form>
    </Card>}
   </div>
  </div>
 </Shell>;
}
