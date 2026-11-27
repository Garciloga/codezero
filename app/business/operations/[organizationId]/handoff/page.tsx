import Link from 'next/link';
import {requireOps,directory,nameOf} from '../../../../../lib/business-operations/server';
import {opsTranslator} from '../../../../../lib/business-operations/i18n';
import {deadlineState} from '../../../../../lib/business-operations/domain.mjs';
import {Shell,Card,Kpi,Empty,Hidden,MemberSelect,Pill,base,s,fmtDate} from '../ui';
import {createHandoff} from '../actions';
import { Button, TextArea, TextField } from "../../../../ui";

type Props={params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export default async function HandoffPage({params,searchParams}:Props){
 const {organizationId}=await params;const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId;
 const sp=await searchParams;const filter=typeof sp.status==='string'?sp.status:'open';
 const [members,res]=await Promise.all([directory(c),c.supabase.from('business_ops_handoffs').select('id,title,client_ref,status,from_user,to_user,from_department,to_department,due_at,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(500)]);
 const all=res.data??[];
 const rows=all.filter(h=>filter==='all'?true:filter==='open'?!['closed','cancelled'].includes(h.status):h.status===filter);
 const count=(st:string[])=>all.filter(h=>st.includes(h.status)).length;
 const back=base(org)+'/handoff',pre=typeof sp.to==='string'?sp.to:undefined,preFrom=typeof sp.from==='string'?sp.from:undefined;
 return <Shell org={org} company={c.companyName} active="handoff" t={t} title="Garciloga Handoff" search={sp}>
  {res.error&&<p role="alert" className={s.alert} data-tone="error">{t('error.UNAVAILABLE')}</p>}
  <div className={s.grid}>
   <Kpi value={count(['draft'])} label={t('status.draft')}/><Kpi value={count(['sent'])} label="Esperando recepción"/>
   <Kpi value={count(['rejected','incomplete'])} label="Rechazadas o incompletas"/><Kpi value={all.filter(h=>!['closed','cancelled'].includes(h.status)&&deadlineState(h.due_at)==='overdue').length} label={t('deadline.overdue')}/>
  </div>
  <div className={s.two}>
   <Card title="Expedientes de transferencia" id="list">
    <nav className={s.inline} aria-label="Filtro" style={{marginBottom:10}}>
     {['open','draft','sent','accepted','incomplete','rejected','closed','all'].map(f=><Link key={f} className={`${s.btn} ${s.ghost}`} aria-current={f===filter?'page':undefined} href={`${back}?status=${f}`}>{f==='open'?'Abiertas':f==='all'?'Todas':t('status.'+f)}</Link>)}
    </nav>
    {rows.length?<ul className={s.list}>{rows.map(h=><li key={h.id} className={s.row}>
     <div><Link href={`${back}/${h.id}`}>{h.title}</Link><div className={s.muted}>{nameOf(members,h.from_user)} ({h.from_department??'—'}) → {nameOf(members,h.to_user)} ({h.to_department??'—'}) · {fmtDate(h.due_at,c.ctx.locale)}</div></div>
     <div className={s.inline}><Pill value={h.status} t={t}/>{!['closed','cancelled'].includes(h.status)&&<Pill value={deadlineState(h.due_at)} t={t} prefix="deadline"/>}</div>
    </li>)}</ul>:<Empty t={t}/>}
    <p style={{marginTop:12}}><a href={`/api/business/operations/${org}/reports?module=handoff`}>{t('common.report')}</a></p>
   </Card>
   <Card title="Nueva transferencia" id="new">
    <form className={s.form} action={createHandoff}>
     <Hidden org={org} back={back}/>
     <TextField label="Título" name="title" maxLength={160} minLength={3} isRequired />
     <TextField label="Cliente o cuenta (opcional)" name="client_ref" maxLength={160} />
     {c.lead?<MemberSelect name="from_user" members={members} label="Responsable saliente" value={preFrom??c.ctx.actorId} optional={false} t={t}/>:<input type="hidden" name="from_user" value={c.ctx.actorId}/>}
     <TextField label="Departamento saliente" name="from_department" maxLength={80} />
     <MemberSelect name="to_user" members={members.filter(m=>m.user_id!==c.ctx.actorId||c.lead)} label="Responsable entrante" value={pre} optional={false} t={t}/>
     <TextField label="Departamento entrante" name="to_department" maxLength={80} />
     <TextArea label="Historial relevante" name="history_summary" maxLength={8000} />
     <label>{t('common.due')}<input type="date" name="due_at"/></label>
     <Button type="submit">{t('common.create')}</Button>
    </form>
   </Card>
  </div>
 </Shell>;
}
