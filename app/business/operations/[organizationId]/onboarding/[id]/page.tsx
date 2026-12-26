import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireOps,directory,nameOf} from '../../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../../lib/business-operations/i18n';
import {onboardingProgress,deadlineState,availableMilestones} from '../../../../../../lib/business-operations/domain.mjs';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {Shell,Card,Kpi,Hidden,Pill,Empty,base,s,fmtDate} from '../../ui';
import {Comments,Audit,UploadForm,fileHref} from '../../blocks';
import {toggleOnboardingTask,onboardingStatus,linkOnboardingMilestone} from '../../actions';
import { Button, Select, TextArea } from "../../../../../ui";

type Props={params:Promise<{organizationId:string;id:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
const PHASE:Record<string,string>={day1:'Día 1',d30:'30 días',d60:'60 días',d90:'90 días'},AREA:Record<string,string>={hr:'RH',it:'TI',manager:'Líder',employee:'Colaborador'},KIND:Record<string,string>={task:'Tarea',tool:'Herramienta',document:'Documento de bienvenida'};
export default async function OnboardingDetail({params,searchParams}:Props){
 const {organizationId,id}=await params;if(!isUuid(id))notFound();
 const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId,me=c.ctx.actorId;
 const [members,or,tr,mr]=await Promise.all([directory(c),c.supabase.from('business_ops_onboardings').select('*').eq('id',id).eq('organization_id',org).maybeSingle(),c.supabase.from('business_ops_onboarding_tasks').select('*').eq('onboarding_id',id).order('due_at'),c.supabase.rpc('business_ops_onboarding_milestones',{p_onboarding:id})]);
 const o=or.data;if(!o)notFound();
 const tasks=tr.data??[];const p=onboardingProgress(tasks);const back=`${base(org)}/onboarding/${id}`;const active=o.status==='active';
 // Sin filas = quien mira no tiene acceso al desarrollo de esa persona: se muestra el enlace, nunca su estado.
 const linked=new Map(((mr.data??[]) as {milestone_key:string;confirmed:boolean;confirmed_by:string|null;can_confirm:boolean}[]).map(m=>[m.milestone_key,m]));
 const usedKeys=tasks.map(x=>x.milestone_key as string|null);
 const milestoneState=(key:string)=>{const m=linked.get(key);if(!m)return null;return m.confirmed?t('milestone.confirmedBy')+' '+nameOf(members,m.confirmed_by):t(m.can_confirm?'milestone.pendingYou':'milestone.pending');};
 const can=(x:{owner_id:string|null;area:string})=>active&&(c.lead||x.owner_id===me||(x.area==='employee'&&o.employee_id===me));
 return <Shell org={org} company={c.companyName} active="onboarding" t={t} title={'Incorporación · '+nameOf(members,o.employee_id)} search={await searchParams}>
  <p><Link href={base(org)+'/onboarding'}>← {t('common.back')}</Link></p>
  <div className={s.grid}>
   <Kpi value={p.percent+'%'} label={`${p.done}/${p.total} tareas`}/>
   {(['day1','d30','d60','d90'] as const).map(k=><Kpi key={k} value={`${p.phases[k].done}/${p.phases[k].total}`} label={PHASE[k]}/>)}
  </div>
  <div className={s.two}>
   <div style={{display:'grid',gap:16}}>
    {(['day1','d30','d60','d90'] as const).map(ph=>{const list=tasks.filter(x=>x.phase===ph);return <Card key={ph} title={PHASE[ph]} id={'ph-'+ph}>
     {list.length?<ul className={s.list}>{list.map(x=>{const dl=deadlineState(x.due_at,{done:!!x.done_at});return <li key={x.id} className={s.row}>
      <div style={{flex:'1 1 240px'}}><strong>{x.title}</strong><div className={s.muted}>{KIND[x.kind]} · {AREA[x.area]} · {nameOf(members,x.owner_id)} · {fmtDate(x.due_at,c.ctx.locale)}{x.requires_evidence?' · requiere evidencia':''}</div>
       {x.milestone_key&&<div className={s.muted} data-milestone={x.milestone_key}>{t('milestone.label')}: {t('milestone.'+x.milestone_key)}{milestoneState(x.milestone_key)?' · '+milestoneState(x.milestone_key):''}</div>}
       {active&&c.lead&&ph!=='day1'&&<details><summary>{t(x.milestone_key?'milestone.change':'milestone.link')}</summary><form className={s.form} action={linkOnboardingMilestone}><Hidden org={org} back={back} extra={{id:x.id}}/>
        <Select label={t('milestone.label')} name="milestone_key" defaultValue={x.milestone_key??''} options={[{id:'',label:t('milestone.none')},...availableMilestones(ph,usedKeys.filter(k=>k!==x.milestone_key)).map(k=>({id:k,label:t('milestone.'+k)}))]}/>
        <Button variant="secondary" type="submit">{t('common.save')}</Button></form></details>}
       {x.evidence_path&&<a href={fileHref(org,x.evidence_path,x.evidence_name??'evidencia')}>📎 {x.evidence_name}</a>}
       {can(x)&&!x.done_at&&x.requires_evidence&&<details><summary>Subir evidencia</summary><UploadForm org={org} back={back} target="evidence" resourceType="onboarding_task" resourceId={x.id} t={t}/></details>}</div>
      <div className={s.inline}>{dl!=='none'&&<Pill value={dl} t={t} prefix="deadline"/>}
       {can(x)&&<form action={toggleOnboardingTask}><Hidden org={org} back={back} extra={{id:x.id,done:x.done_at?'0':'1'}}/><Button variant={(x.done_at)?'primary':'secondary'} type="submit" aria-pressed={!!x.done_at}>{x.done_at?'✓ '+nameOf(members,x.done_by):'Completar'}</Button></form>}</div>
     </li>;})}</ul>:<Empty t={t}/>}
    </Card>;})}
   </div>
   <div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title="Confirmación de integración operativa" id="confirm">
     <p><Pill value={o.status} t={t}/> <span className={s.muted}>RH: {nameOf(members,o.hr_owner_id)} · TI: {nameOf(members,o.it_owner_id)} · Líder: {nameOf(members,o.manager_id)}</span></p>
     {o.integration_confirmed_at&&<p>Confirmado por {nameOf(members,o.integration_confirmed_by)} el {fmtDate(o.integration_confirmed_at,c.ctx.locale)}. {o.confirmation_note}</p>}
     {active&&c.lead&&o.employee_id!==me&&<form className={s.form} action={onboardingStatus}><Hidden org={org} back={back} extra={{id,status:'completed'}}/>
      <TextArea label="Nota de confirmación" name="confirmation_note" maxLength={1000} />
      <Button type="submit" disabled={!p.ready}>Confirmar integración</Button>{!p.ready&&<p className={s.muted}>Disponible al completar todas las tareas.</p>}</form>}
     {active&&c.lead&&<form action={onboardingStatus} style={{marginTop:10}}><Hidden org={org} back={back} extra={{id,status:'cancelled'}}/><Button variant="danger" type="submit">{t('action.cancelled')}</Button></form>}
    </Card>
    <Comments c={c} type="onboarding" id={id} members={members} back={back} t={t}/>
    <Audit c={c} resourceIds={[id,...tasks.map(x=>x.id)]} members={members} t={t}/>
   </div>
  </div>
 </Shell>;
}
