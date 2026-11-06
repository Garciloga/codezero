import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {loadLeadInbox} from '../../../../lib/crm-leads-server';
import {channelLabel,contactMethod,productLabel,organicRouteLabel,organicTeamLabel,organicEmailStatus,organicRequestLabel,organicContactHorizonLabel} from '../../../../lib/crm-leads';
import '../crm-premium.css';

export const dynamic='force-dynamic';
const FILTERS={pendientes:'pending',demostraciones:'demo',leidas:'read',todas:'all'} as const;
const date=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(iso));

/** CRM-03: private prospect notification center (owner/admin only, service-role reads after staff check). */
export default async function LeadInbox({searchParams}:{searchParams:Promise<{filtro?:string;id?:string}>}){
 const staff=await operationsStaff();if(!staff||await supportSession())notFound();
 const sp=await searchParams,key=(sp.filtro&&sp.filtro in FILTERS?sp.filtro:sp.id?'todas':'pendientes') as keyof typeof FILTERS;
 const {items,pending,total,summary,followups,funnel}=await loadLeadInbox(createAdminSupabase(),staff.user.id,FILTERS[key]);
 return <main className="wrap crm-x">
  <header className="crm-head"><div><span className="crm-eyebrow">Privado · Personal autorizado</span><h1>Solicitudes de prospectos</h1>
   <p className="crm-sub">Cada solicitud comercial recibida crea o actualiza su prospecto en Harkat. {pending} pendiente{pending===1?'':'s'} de {total}.</p></div>
   <nav className="crm-links" aria-label="Accesos relacionados"><Link prefetch={false} href="/admin/crm">Harkat</Link><Link prefetch={false} href="/notifications">Centro de notificaciones</Link></nav>
  </header>
  <section className="card" aria-labelledby="crm-organic-summary-title">
   <h2 id="crm-organic-summary-title">Captación desde el sitio web</h2>
   <p className="muted">Solicitudes registradas en la bandeja, no visitantes únicos, demostraciones realizadas ni ventas. Las conversiones aún no se miden aquí.</p>
   <div className="grid grid3" aria-label="Solicitudes orgánicas">
    <div><strong>{summary.total}</strong><p>Solicitudes web en esta muestra</p></div>
    <div><strong>{summary.last7}</strong><p>Recibidas en 7 días</p></div>
    <div><strong>{summary.last30}</strong><p>Recibidas en 30 días</p></div>
    <div><strong>{summary.demoRequests}</strong><p>Solicitudes de demostración (no agendadas)</p></div>
    <div><strong>{summary.informationRequests}</strong><p>Solicitudes de información</p></div>
   </div>
   {summary.isSample?<p className="muted">Muestra limitada a las 200 solicitudes más recientes de todos los canales. Los conteos pueden ser parciales.</p>:null}
   {summary.bySource.length>0?<p><strong>Origen declarado:</strong> {summary.bySource.map(x=>x.label+' ('+x.count+')').join(' · ')}</p>:null}
   {summary.byProduct.length>0?<p><strong>Intereses:</strong> {summary.byProduct.map(x=>x.label+' ('+x.count+')').join(' · ')}</p>:null}
  </section>
  <section className="card" aria-labelledby="organic-prospects-stages">
   <h2 id="organic-prospects-stages">Progreso comercial registrado · Solicitudes web</h2>
   <p className="muted">Etapa actual de los expedientes únicos asociados a las solicitudes web visibles. Estar en «Demostración» no acredita una reunión celebrada; «Venta cerrada» no acredita un cobro.</p>
   <div className="grid grid3">
    <div><strong>{funnel.accounts}</strong><p>Prospectos únicos vinculados</p></div>
    <div><strong>{funnel.inConversation}</strong><p>Contactados, en demostración o propuesta</p></div>
    <div><strong>{funnel.closedWon}</strong><p>Marcados como venta cerrada</p></div>
   </div>
   <p><strong>Etapas:</strong> {Object.entries(funnel.stages).map(([stage,count])=>funnel.labels[stage as keyof typeof funnel.labels]+' ('+count+')').join(' · ')}</p>
   {funnel.partial?<p className="muted">Lectura parcial: la bandeja solo muestra las 200 solicitudes más recientes o existen expedientes no disponibles. No utilices estos datos como tasa de conversión histórica.</p>:null}
  </section>
  <section className="card" aria-labelledby="nara-commercial-followup">
   <span className="pill">Nara · Seguimiento comercial</span>
   <h2 id="nara-commercial-followup">Comunicaciones consentidas · últimos 30 días</h2>
   <p className="muted">Estado de la cola real de correos de seguimiento comercial. No incluye respuestas recibidas, citas ni ventas. Enviar no significa entregar.</p>
   <p><strong>Automatización:</strong> {process.env.GARCILOGA_LEAD_FOLLOWUP_ENABLED!=='1'?'Desactivada en este entorno':process.env.GARCILOGA_LEAD_FOLLOWUP_SEND_ENABLED==='1'?'Seguimiento autorizado para cola en este entorno':'Simulación de elegibilidad: no se encolan correos'}</p>
   <div className="grid grid3">
    <div><strong>{followups.queued}</strong><p>En cola / procesándose</p></div>
    <div><strong>{followups.sent}</strong><p>Enviados sin entrega confirmada</p></div>
    <div><strong>{followups.delivered}</strong><p>Entregados según proveedor</p></div>
    <div><strong>{followups.failed}</strong><p>Fallidos o rebotados</p></div>
    <div><strong>{followups.suppressed}</strong><p>Suprimidos</p></div>
   </div>
   {followups.sampleLimited?<p className="muted">Consulta limitada a los 500 eventos más recientes. El conteo puede ser parcial.</p>:null}
  </section>
  <nav className="crm-tabs" aria-label="Filtro">{Object.keys(FILTERS).map(f=><Link prefetch={false} key={f} href={'/admin/crm/solicitudes?filtro='+f} aria-current={f===key?'page':undefined}>{f==='pendientes'?`Pendientes (${pending})`:f==='demostraciones'?`Demostraciones solicitadas (${summary.demoRequests})`:f==='leidas'?'Leídas':'Todas'}</Link>)}</nav>
  {pending>0&&key!=='demostraciones'&&<form method="post" action="/api/admin/crm/leads"><input type="hidden" name="action" value="read_all"/><input type="hidden" name="filtro" value={key}/><button type="submit">Marcar todas como leídas</button></form>}
  {items.length===0?<p role="status">No hay solicitudes en esta vista.</p>:<ul className="crm-list" aria-label="Solicitudes">{items.map(r=>
   <li key={r.id} id={'solicitud-'+r.id} data-state={r.read?'read':'pending'} aria-current={sp.id===r.id?'true':undefined} className={'crm-card'+(r.read?'':' warn')}>
    <p><span className="crm-pill">{r.read?'Leída':'Pendiente'}</span> {r.account_created?'Prospecto nuevo':'Prospecto existente actualizado'}{r.repeat_count>0?` · ${r.repeat_count} reintento${r.repeat_count===1?'':'s'} agrupado${r.repeat_count===1?'':'s'}`:''}</p>
    <h2>{r.company??r.contact_name??'Solicitud web'}</h2>
    <dl>
     <dt>Nombre</dt><dd>{r.contact_name??'—'}</dd>
     <dt>Empresa</dt><dd>{r.company??'—'}</dd>
     <dt>Medio de contacto</dt><dd>{contactMethod(r)}{r.contact_email?<> · <a href={'mailto:'+r.contact_email}>{r.contact_email}</a></>:null}{r.contact_phone?' · '+r.contact_phone:''}</dd>
     <dt>Producto de interés</dt><dd>{productLabel(r.product)}</dd>
     {r.channel==='web'?<><dt>Tipo de solicitud</dt><dd>{organicRequestLabel(r.detail)}</dd><dt>Preferencia de contacto</dt><dd>{organicContactHorizonLabel(r.detail)}</dd><dt>Ruta sugerida</dt><dd>{organicRouteLabel(r.detail)}</dd><dt>Tamaño de equipo</dt><dd>{organicTeamLabel(r.detail)}</dd><dt>Consentimiento comercial</dt><dd>{organicEmailStatus(r)}</dd></>:null}
     <dt>Fecha</dt><dd><time dateTime={r.created_at}>{date(r.created_at)}</time></dd>
     <dt>Origen</dt><dd>{channelLabel(r.channel)}{r.origin?` (${r.origin})`:''}</dd>
    </dl>
    <form method="post" action="/api/admin/crm/leads"><input type="hidden" name="id" value={r.id}/><input type="hidden" name="filtro" value={key}/>
     <button type="submit" name="action" value="open">Abrir expediente</button>
     {!r.read&&<button type="submit" name="action" value="read">Marcar como leída</button>}
    </form>
   </li>)}</ul>}
 </main>;
}
