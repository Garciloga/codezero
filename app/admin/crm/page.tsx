import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {CRM_STAGES,CRM_STAGE_LABELS,CRM_SOURCES,CRM_SOURCE_LABELS,CRM_LOST_REASONS,CRM_LOST_LABELS,crmCanMove,crmPipeline,formatMxn,type CrmDeal} from '../../../lib/crm';
import {ALERT_LABELS,type AlertKind} from '../../../lib/retention-alerts';
import LocalizedContent from '../../components/localization/server';
import {operationsEnabled as talentOperationsEnabled} from '../../../lib/talent/operations/workspace';
type Account=CrmDeal&{source:string;organization_id:string|null;next_step:string|null;lost_reason:string|null;crm_contacts:{full_name:string|null;email:string|null;phone:string|null}[]};
/** CRM-01 · RET-05: prospects, contacts, closed sales and retention alerts (platform staff only). */
export default async function CrmPage({searchParams}:{searchParams:Promise<{result?:string;stage?:string}>}){
 const staff=await operationsStaff();if(!staff)notFound();
 const isOwner=staff.profile.role==='owner';
 const {result,stage}=await searchParams,admin=createAdminSupabase();
 const [accounts,alerts,companies]=await Promise.all([
  admin.from('crm_accounts').select('id,name,stage,source,organization_id,expected_seats,expected_mxn_cents,next_step,next_step_at,lost_reason,updated_at,closed_at,crm_contacts(full_name,email,phone)').order('updated_at',{ascending:false}).limit(500),
  admin.from('retention_alerts').select('id,kind,severity,organization_id,user_id,crm_account_id,detail,created_at').is('resolved_at',null).order('created_at',{ascending:false}).limit(100),
  admin.from('organizations').select('id,name').order('name')]);
 if(accounts.error||alerts.error||companies.error)throw Error('CRM_DATA_UNAVAILABLE');
 const rows=(accounts.data??[]) as Account[],pipeline=crmPipeline(rows);
 const shown=CRM_STAGES.includes(stage as never)?rows.filter(r=>r.stage===stage):rows;
 const companyName=(id:string|null)=>companies.data?.find(c=>c.id===id)?.name??null;
 const target=(a:{organization_id:string|null;user_id:string|null;crm_account_id:string|null})=>a.organization_id?companyName(a.organization_id)??'Compañía':a.crm_account_id?rows.find(r=>r.id===a.crm_account_id)?.name??'Oportunidad':'Alumno de pago';
 return <LocalizedContent><main className="wrap">
  <h1>CRM: prospectos, contactos y ventas</h1>{isOwner&&<p><Link href="/admin/direccion/facturacion">Facturación e impuestos reales de Stripe</Link> · <Link href="/notifications">Prospectos y notificaciones</Link></p>}<p><Link prefetch={false} href="/admin">Administración</Link> · <Link prefetch={false} href="/admin/operations">Operación</Link> · <Link prefetch={false} href="/admin/beta">Beta cerrada</Link></p>
  {talentOperationsEnabled()&&<p><Link prefetch={false} href="/talent/operaciones">Talent · CRM</Link></p>}
  {result&&<p role="status">{result==='saved'?'Cambios guardados.':result==='invalid'?'Revisa los datos: nombre, correo, teléfono, importe y fecha.':'No se pudo guardar. Revisa la etapa y tus permisos.'}</p>}
  <section className="grid grid4">
   <div className="card"><span className="muted">Pronóstico ponderado</span><div className="stat">{formatMxn(pipeline.weightedCents)}</div><small className="muted">Estimación, no ingreso.</small></div>
   <div className="card"><span className="muted">Valor esperado de ventas cerradas este mes</span><div className="stat">{formatMxn(pipeline.wonThisMonthCents)}</div></div>
   <div className="card"><span className="muted">Tasa de cierre</span><div className="stat">{pipeline.winRate==null?'—':Math.round(pipeline.winRate*100)+' %'}</div></div>
   <div className="card"><span className="muted">Seguimientos vencidos</span><div className="stat">{pipeline.overdue}</div></div>
  </section>
  <section className="card"><h2>Embudo comercial</h2>
  <p className="muted">Tablero de seguimiento. Los importes representan oportunidades estimadas, nunca cobros recibidos.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12,alignItems:'start'}}>
   {CRM_STAGES.map(s=><div key={s} className="card" style={{padding:12,minWidth:0}}>
    <h3 style={{fontSize:'1rem'}}>{CRM_STAGE_LABELS[s]}</h3>
    <div className="stat">{pipeline.byStage[s].count}</div>
    <small className="muted">{formatMxn(pipeline.byStage[s].cents)} estimados</small>
    <div style={{display:'grid',gap:7,margin:'12px 0'}}>
     {rows.filter(a=>a.stage===s).slice(0,3).map(a=><a key={a.id} style={{overflowWrap:'anywhere'}} href={isOwner?'/admin/direccion/clientes/'+a.id:'#account-'+a.id} translate="no">{a.name}</a>)}
     {pipeline.byStage[s].count>3&&<small className="muted">Y {pipeline.byStage[s].count-3} más</small>}
    </div>
    <Link prefetch={false} className="btn secondary" href={`/admin/crm?stage=${s}`}>Ver etapa</Link>
   </div>)}
  </div>
  <p><Link prefetch={false} href="/admin/crm">Ver todas las oportunidades</Link></p>
 </section>
 <section className="card"><h2>Seguimientos vencidos</h2>
  <p className="muted">Oportunidades abiertas que necesitan atención. Se ordenan por fecha pendiente más antigua.</p>
  {rows.filter(a=>!['won','lost'].includes(a.stage)&&a.next_step_at&&Date.parse(a.next_step_at)<Date.now())
   .sort((a,b)=>Date.parse(a.next_step_at!)-Date.parse(b.next_step_at!)).slice(0,8).map(a=>
   <p key={a.id}><a href={isOwner?'/admin/direccion/clientes/'+a.id:'#account-'+a.id} translate="no">{a.name}</a> · {a.next_step_at?.slice(0,10)} · {a.next_step||'Definir siguiente paso'}</p>)}
  {!pipeline.overdue&&<p className="muted">Sin seguimientos vencidos.</p>}
 </section>
  <section className="card"><h2>Alertas de retención abiertas</h2>{alerts.data?.length?<ul>{alerts.data.map(a=><li key={a.id}><strong>{ALERT_LABELS[a.kind as AlertKind]}</strong> · <span translate="no">{target(a)}</span> · <span className="pill">{a.severity==='critical'?'Crítica':a.severity==='warning'?'Atención':'Informativa'}</span> <form action="/api/admin/crm" method="post" style={{display:'inline'}}><input type="hidden" name="action" value="resolve_alert"/><input type="hidden" name="alert_id" value={a.id}/><button className="btn secondary">Marcar atendida</button></form></li>)}</ul>:<p className="muted">Sin alertas abiertas. El cálculo corre una vez al día.</p>}</section>
  <section className="card"><h2>Nuevo prospecto</h2><form action="/api/admin/crm" method="post" className="grid grid2"><input type="hidden" name="action" value="create"/>
   <label>Empresa o persona<input name="name" required minLength={2} maxLength={160}/></label>
   <label>Origen<select name="source" defaultValue="web">{CRM_SOURCES.map(s=><option key={s} value={s}>{CRM_SOURCE_LABELS[s]}</option>)}</select></label>
   <label>Contacto<input name="contact_name" maxLength={120}/></label><label>Correo<input name="contact_email" type="email" maxLength={200}/></label>
   <label>Teléfono<input name="contact_phone" maxLength={20}/></label><label>Asientos estimados<input name="expected_seats" type="number" min={1} max={100000}/></label>
   <label>Valor mensual estimado (MXN)<input name="expected_mxn" inputMode="decimal" maxLength={12}/></label><label>Próximo paso<input name="next_step" maxLength={300}/></label>
   <label>Fecha del próximo paso<input name="next_step_at" type="date"/></label><div><button className="btn">Guardar prospecto</button></div>
  </form></section>
  {shown.map(r=><section className="card" id={'account-'+r.id} key={r.id}>
   <h2 translate="no">{r.name}</h2>
   {isOwner&&<p><Link className="btn secondary" href={'/admin/direccion/clientes/'+r.id}>Abrir ficha 360°</Link></p>}
   <p><span className="pill">{CRM_STAGE_LABELS[r.stage]}</span> · {CRM_SOURCE_LABELS[r.source as keyof typeof CRM_SOURCE_LABELS]??r.source} · {r.expected_seats??'—'} asientos · {formatMxn(r.expected_mxn_cents)} al mes{r.lost_reason&&<> · Motivo: {CRM_LOST_LABELS[r.lost_reason as keyof typeof CRM_LOST_LABELS]}</>}{r.organization_id&&<> · Cliente: <span translate="no">{companyName(r.organization_id)}</span></>}</p>
   {r.crm_contacts.map((c,i)=><p key={i} className="muted" translate="no">{[c.full_name,c.email,c.phone].filter(Boolean).join(' · ')}</p>)}
   {r.next_step&&<p>Próximo paso: {r.next_step}{r.next_step_at&&<> ({r.next_step_at.slice(0,10)})</>}</p>}
   {CRM_STAGES.some(s=>crmCanMove(r.stage,s))&&<form action="/api/admin/crm" method="post"><input type="hidden" name="action" value="move"/><input type="hidden" name="account_id" value={r.id}/>
    <label>Mover a<select name="stage">{CRM_STAGES.filter(s=>crmCanMove(r.stage,s)).map(s=><option key={s} value={s}>{CRM_STAGE_LABELS[s]}</option>)}</select></label>
    <label>Motivo si se pierde<select name="lost_reason" defaultValue=""><option value="">—</option>{CRM_LOST_REASONS.map(x=><option key={x} value={x}>{CRM_LOST_LABELS[x]}</option>)}</select></label>
    {r.stage==='proposal'&&<label>Compañía cliente al cerrar<select name="organization_id" defaultValue=""><option value="">Sin vincular</option>{companies.data?.map(c=><option key={c.id} value={c.id} translate="no">{c.name}</option>)}</select></label>}
    <label>Nota<input name="note" maxLength={2000}/></label><button className="btn secondary">Actualizar etapa</button></form>}
   {r.stage!=='won'&&r.stage!=='lost'&&<form action="/api/admin/crm" method="post"><input type="hidden" name="action" value="note"/><input type="hidden" name="account_id" value={r.id}/><label>Nota de seguimiento<input name="body" maxLength={2000}/></label><label>Nuevo próximo paso<input name="next_step" maxLength={300}/></label><label>Fecha<input name="next_step_at" type="date"/></label><button className="btn secondary">Registrar seguimiento</button></form>}
  </section>)}
 </main></LocalizedContent>;
}
