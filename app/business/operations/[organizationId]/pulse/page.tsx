import {requireOps,nameOf} from '../../../../../lib/business-operations/server';
import {loadPulse} from '../../../../../lib/business-operations/queries';
import {opsTranslator} from '../../../../../lib/business-operations/i18n';
import {compareSnapshot} from '../../../../../lib/business-operations/domain.mjs';
import {Shell,Card,Kpi,Hidden,Empty,base,s,fmtDate} from '../ui';
import {takePulseSnapshot,savePulseSettings,reassignTask} from '../actions';
import { Button, TextField } from "../../../../ui";

type Props={params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
const ALERT:Record<string,string>={overload:'Carga por encima del umbral configurado',absent_with_work:'Ausencia registrada con tareas abiertas',blocked:'Tareas bloqueadas'};
export default async function PulsePage({params,searchParams}:Props){
 const {organizationId}=await params;const c=await requireOps(organizationId);const t=opsTranslator(c.ctx.locale);const org=c.ctx.organizationId;const sp=await searchParams;
 const back=base(org)+'/pulse';
 if(!c.lead)return <Shell org={org} company={c.companyName} active="pulse" t={t} title="Garciloga Team Pulse" search={sp}><Card><p>{t('error.FORBIDDEN')}</p></Card></Shell>;
 const [{pulse,members,settings,tasks,hasData},snaps]=await Promise.all([loadPulse(c),c.supabase.from('business_ops_pulse_snapshots').select('id,taken_at,metrics').eq('organization_id',org).order('taken_at',{ascending:false}).limit(12)]);
 const last=snaps.data?.[0];const delta=compareSnapshot(pulse.totals as unknown as Record<string,number>,last?.metrics as Record<string,number>|undefined);
 const d=(k:string)=>delta&&typeof delta[k]==='number'?` (${delta[k]>0?'+':''}${delta[k]} vs. corte)`:'';
 const maxLoad=Math.max(settings.overload_threshold,...pulse.rows.map(r=>r.load));
 return <Shell org={org} company={c.companyName} active="pulse" t={t} title="Garciloga Team Pulse" search={sp}>
  <p className={s.muted} role="note">{t('pulse.disclaimer')}</p>
  {!hasData&&<p className={s.alert} data-tone="ok">{t('common.noData')}</p>}
  <div className={s.grid}>
   <Kpi value={pulse.totals.open} label={'Tareas abiertas'+d('open')}/><Kpi value={pulse.totals.overdue} label={'Vencidas'+d('overdue')}/>
   <Kpi value={pulse.totals.blocked} label={'Casos bloqueados'+d('blocked')}/><Kpi value={pulse.totals.absent} label={'Ausencias registradas hoy'+d('absent')}/>
   <Kpi value={pulse.totals.compliance===null?'—':pulse.totals.compliance+'%'} label="Cumplimiento en plazo"/>
  </div>
  <div className={s.two}>
   <div style={{display:'grid',gap:16}}>
    <Card title="Carga laboral y distribución de responsabilidades" id="load">
     {pulse.rows.length?<div className={s.tableWrap}><table className={s.table}><thead><tr><th>Colaborador</th><th>Carga</th><th>Abiertas</th><th>Vencidas</th><th>Bloqueadas</th><th>Handoffs</th><th>Onboarding</th></tr></thead><tbody>
      {pulse.rows.map(r=><tr key={r.userId}><td>{r.name}{r.absent?' · ausente':''}</td><td style={{minWidth:120}}><div className={s.bar} data-tone={r.overloaded?'danger':undefined} role="img" aria-label={`Carga ${r.load} de umbral ${settings.overload_threshold}`}><span style={{width:Math.round(r.load/maxLoad*100)+'%'}}/></div><span className={s.muted}>{r.load}</span></td><td>{r.open}</td><td>{r.overdue}</td><td>{r.blocked}</td><td>{r.pendingHandoffs}</td><td>{r.onboarding}</td></tr>)}
     </tbody></table></div>:<Empty t={t}/>}
     <p className={s.muted}>Carga = suma ponderada por prioridad de tareas abiertas (baja 1, normal 2, alta 3, crítica 5).</p>
    </Card>
    <Card title="Alertas operativas" id="alerts">
     {pulse.alerts.length?<ul className={s.list}>{pulse.alerts.map((a,i)=><li key={i} className={s.row}><span>{ALERT[a.kind]} — <strong>{nameOf(members,a.userId)}</strong></span><span className={s.muted}>{Object.entries(a.detail).map(([k,v])=>k+': '+v).join(' · ')}</span></li>)}</ul>:<Empty t={t} text="Sin alertas con los datos registrados."/>}
    </Card>
    <Card title="Recomendaciones de apoyo (requieren tu autorización)" id="rec">
     {pulse.recommendations.length?<ul className={s.list}>{pulse.recommendations.map((r,i)=>{const open=tasks.filter(x=>x.assignee_id===r.from&&!['done','cancelled'].includes(x.status));return <li key={i} className={s.row}>
      <div>Apoyar a <strong>{nameOf(members,r.from)}</strong> ({r.reason==='absence'?'ausencia':'sobrecarga'}) con <strong>{nameOf(members,r.to)}</strong></div>
      {open.length>0&&<form action={reassignTask} className={s.inline}><Hidden org={org} back={back} extra={{assignee_id:r.to,reason:'Redistribución autorizada desde Team Pulse'}}/>
       <select className={s.input} name="id" aria-label="Tarea a redistribuir" style={{width:'auto'}}>{open.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select>
       <Button type="submit">Redistribuir</Button></form>}</li>;})}</ul>:<Empty t={t} text="Sin recomendaciones."/>}
    </Card>
   </div>
   <div style={{display:'grid',gap:16,alignContent:'start'}}>
    <Card title="Comparativos históricos" id="hist">
     {snaps.data?.length?<div className={s.tableWrap}><table className={s.table}><thead><tr><th>Corte</th><th>Abiertas</th><th>Vencidas</th><th>Bloq.</th><th>Cumpl.</th></tr></thead><tbody>
      {snaps.data.map(x=>{const m=x.metrics as Record<string,number|null>;return <tr key={x.id}><td>{fmtDate(x.taken_at,c.ctx.locale)}</td><td>{m.open??'—'}</td><td>{m.overdue??'—'}</td><td>{m.blocked??'—'}</td><td>{m.compliance==null?'—':m.compliance+'%'}</td></tr>;})}
     </tbody></table></div>:<Empty t={t} text="Sin cortes históricos. Registra el primero para comparar."/>}
     <form action={takePulseSnapshot} style={{marginTop:12}}><Hidden org={org} back={back}/><Button type="submit">Registrar corte de hoy</Button></form>
    </Card>
    {c.admin&&<Card title="Umbrales" id="cfg">
     <form className={s.form} action={savePulseSettings}><Hidden org={org} back={back}/>
      <TextField label="Umbral de sobrecarga (puntos)" name="overload_threshold" defaultValue={settings.overload_threshold} inputMode="numeric" />
      <TextField label="Días para “vence pronto”" name="due_soon_days" defaultValue={settings.due_soon_days} inputMode="numeric" />
      <Button type="submit">{t('common.save')}</Button></form>
     {!settings.configured&&<p className={s.muted}>Usando valores predeterminados.</p>}
    </Card>}
   </div>
  </div>
 </Shell>;
}
