import Link from 'next/link';
import {taskActions,deadlineState} from '../../../../../lib/business-operations/domain.mjs';
import {nameOf,type OpsContext,type Member} from '../../../../../lib/business-operations/server';
import type {T} from '../../../../../lib/business-operations/i18n';
import {Hidden,Pill,Empty,s,fmtDate} from '../ui';
import {taskTransition,reassignTask} from '../actions';
import { Button, TextField } from "../../../../ui";

export type TaskRow={id:string;title:string;description:string|null;status:string;priority:string;assignee_id:string|null;created_by:string|null;due_at:string|null;requires_approval:boolean;depends_on:string[];parent_id:string|null;blocked_reason:string|null;escalation_level:number;workflow_id:string|null;approved_by:string|null};
export function TaskList({c,tasks,all,members,back,t,detailBase}:{c:OpsContext;tasks:TaskRow[];all:TaskRow[];members:Member[];back:string;t:T;detailBase:string}){
 if(!tasks.length)return <Empty t={t}/>;
 const byId=new Map(all.map(x=>[x.id,x]));
 return <ul className={s.list}>{tasks.map(task=>{
  const deps=task.depends_on.map(d=>byId.get(d)).filter(Boolean) as TaskRow[];
  const subs=all.filter(x=>x.parent_id===task.id);
  const actions=taskActions(task,c.ctx.actorId,c.lead,{dependenciesDone:deps.every(d=>['done','cancelled'].includes(d.status)),subtasksDone:subs.every(x=>['done','cancelled'].includes(x.status))});
  const dl=deadlineState(task.due_at,{done:['done','cancelled'].includes(task.status)});
  return <li key={task.id} className={s.row} id={'task-'+task.id} style={{marginLeft:task.parent_id?24:0}}>
   <div style={{minWidth:0,flex:'1 1 260px'}}>
    <Link href={`${detailBase}?task=${task.id}#task-${task.id}`}>{task.parent_id?'↳ ':''}{task.title}</Link>
    <div className={s.muted}>{nameOf(members,task.assignee_id)} · {fmtDate(task.due_at,c.ctx.locale)}{task.requires_approval?' · requiere aprobación':''}{task.approved_by?' · aprobada por '+nameOf(members,task.approved_by):''}{task.escalation_level>0?` · escalación ${task.escalation_level}`:''}</div>
    {deps.length>0&&<div className={s.muted}>Depende de: {deps.map(d=>d.title+(d.status==='done'?' ✓':'')).join(', ')}</div>}
    {task.status==='blocked'&&task.blocked_reason&&<div className={s.muted}>Bloqueo: {task.blocked_reason}</div>}
   </div>
   <div className={s.inline}>
    <Pill value={task.priority} t={t} prefix="priority"/><Pill value={task.status} t={t}/>{dl!=='done'&&dl!=='none'&&<Pill value={dl} t={t} prefix="deadline"/>}
    {actions.map(a=><form key={a} action={taskTransition} className={s.inline}><Hidden org={c.ctx.organizationId} back={back} extra={{id:task.id,status:a}}/>
     {a==='blocked'&&<input className={s.input} name="blocked_reason" placeholder={t('common.reason')} required minLength={3} maxLength={500} aria-label={t('common.reason')}/>}
     <Button variant="secondary" type="submit">{t('action.'+a)}</Button></form>)}
    {c.lead&&!['done','cancelled'].includes(task.status)&&<details><summary>Reasignar</summary><form action={reassignTask} className={s.form}>
     <Hidden org={c.ctx.organizationId} back={back} extra={{id:task.id}}/>
     <label>Nuevo responsable<select name="assignee_id" required defaultValue="">{[<option key="" value="" disabled>—</option>,...members.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)]}</select></label>
     <TextField label={t('common.reason')} name="reason" maxLength={500} /><Button type="submit">{t('common.save')}</Button></form></details>}
   </div>
  </li>;})}</ul>;
}
