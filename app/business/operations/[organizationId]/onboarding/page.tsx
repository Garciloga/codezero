import Link from 'next/link';
import {requireOps,directory,nameOf} from '../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../lib/business-operations/i18n';
import {onboardingProgress,LINKABLE_MILESTONES} from '../../../../../lib/business-operations/domain.mjs';
import {Shell,Card,Kpi,Hidden,MemberSelect,Empty,Pill,base,s,fmtDate} from '../ui';
import {createOnboardingTemplate,startOnboarding} from '../actions';
import { Button, DatePicker, Select, TextField } from "../../../../ui";

type Props={params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export default async function OnboardingPage({params,searchParams}:Props){
 const {organizationId}=await params;const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId;
 const [members,tpl,obs,tasks]=await Promise.all([directory(c),c.supabase.from('business_ops_onboarding_templates').select('id,name,position_key,tasks,active').eq('organization_id',org).order('name'),
  c.supabase.from('business_ops_onboardings').select('id,employee_id,position_key,start_date,status,manager_id').eq('organization_id',org).order('start_date',{ascending:false}).limit(500),
  c.supabase.from('business_ops_onboarding_tasks').select('id,onboarding_id,phase,done_at,due_at,owner_id').eq('organization_id',org).limit(10000)]);
 const back=base(org)+'/onboarding';const all=obs.data??[];const ts=tasks.data??[];
 const now=Date.now();const overdue=ts.filter(x=>!x.done_at&&x.due_at&&Date.parse(x.due_at)<now).length;
 const mine=ts.filter(x=>x.owner_id===c.ctx.actorId&&!x.done_at).length;
 const positions=[...new Set(members.map(m=>m.position_key).filter(Boolean))] as string[];
 return <Shell org={org} company={c.companyName} active="onboarding" t={t} title="Garciloga Onboarding" search={await searchParams}>
  {obs.error&&<p role="alert" className={s.alert} data-tone="error">{t('error.UNAVAILABLE')}</p>}
  <div className={s.grid}><Kpi value={all.filter(o=>o.status==='active').length} label="Incorporaciones activas"/><Kpi value={all.filter(o=>o.status==='completed').length} label="Integración confirmada"/><Kpi value={overdue} label="Tareas vencidas"/><Kpi value={mine} label="Mis tareas pendientes"/></div>
  <div className={s.two}>
   <Card title="Progreso por persona" id="list">
    {all.length?<ul className={s.list}>{all.map(o=>{const p=onboardingProgress(ts.filter(x=>x.onboarding_id===o.id));return <li key={o.id} className={s.row}>
     <div style={{flex:'1 1 240px'}}><Link href={`${back}/${o.id}`}>{nameOf(members,o.employee_id)}</Link><div className={s.muted}>{o.position_key??'—'} · inicio {fmtDate(o.start_date,c.ctx.locale)} · {p.done}/{p.total}</div>
      <div className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent} aria-label={'Progreso '+nameOf(members,o.employee_id)}><span style={{width:p.percent+'%'}}/></div></div>
     <Pill value={o.status} t={t}/></li>;})}</ul>:<Empty t={t}/>}
    <p style={{marginTop:12}}><a href={`/api/business/operations/${org}/reports?module=onboarding`}>{t('common.report')}</a></p>
   </Card>
   {c.lead&&<div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title="Iniciar incorporación" id="start">
     {tpl.data?.filter(x=>x.active).length?<form className={s.form} action={startOnboarding}><Hidden org={org} back={back}/>
      <MemberSelect name="employee_id" members={members} label="Colaborador" optional={false} t={t}/>
      <Select label="Plantilla por puesto" name="template_id" mark="required" options={[...tpl.data.filter(x=>x.active).map((x) => ({ id: String(x.id), label: String(`${x.name}${x.position_key?' · '+x.position_key:''}`) }))]} />
      <DatePicker label="Fecha de inicio" name="start" mark="required" />
      <MemberSelect name="hr_owner_id" members={members} label="Responsable de RH" t={t}/>
      <MemberSelect name="it_owner_id" members={members} label="Responsable de TI" t={t}/>
      <MemberSelect name="manager_id" members={members} label="Líder directo" value={c.ctx.actorId} t={t}/>
      <Button type="submit">Iniciar</Button></form>:<Empty t={t} text="Crea primero una plantilla por puesto."/>}
    </Card>
    <Card title="Plantilla por puesto" id="tpl">
     <form className={s.form} action={createOnboardingTemplate}><Hidden org={org} back={back}/>
      <TextField label="Nombre" name="name" maxLength={120} minLength={3} isRequired />
      <TextField label="Clave de puesto" name="position_key" /><datalist id="positions">{positions.map(p=><option key={p} value={p}/>)}</datalist>
      <label>Tareas (una por línea: <code>Título | fase(day1,d30,d60,d90) | área(hr,it,manager,employee) | tipo(task,tool,document) | evidencia(sí) | hito(opcional)</code>)
       <textarea name="tasks" required placeholder={'Contrato firmado | day1 | hr | document | sí\nCuenta de correo y VPN | day1 | it | tool\nDocumento de bienvenida | day1 | hr | document\nPrimera revisión 30 días | d30 | manager | task | | d30-first-one-on-one\nObjetivos 60 días | d60 | manager\nRevisión 90 días | d90 | manager | task | | d90-autonomy-review'}/></label>
      <details><summary>{t('milestone.help')}</summary><p className={s.muted}>{t('milestone.templateHint')}</p><ul className={s.list}>{LINKABLE_MILESTONES.map(k=><li key={k}><code>{k}</code> · {t('milestone.'+k)}</li>)}</ul></details>
      <Button type="submit">{t('common.save')}</Button></form>
     {tpl.data&&tpl.data.length>0&&<ul className={s.list} style={{marginTop:10}}>{tpl.data.map(x=><li key={x.id} className={s.muted}>{x.name} · {(x.tasks as unknown[]).length} tareas</li>)}</ul>}
    </Card>
   </div>}
  </div>
 </Shell>;
}
