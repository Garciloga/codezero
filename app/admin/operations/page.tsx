import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {domainStatus,DOMAIN_CUTOVER_STEPS} from '../../../lib/custom-domain';
import {DATA_LIFECYCLE,DATA_LIFECYCLE_EXCLUDED} from '../../../lib/data-lifecycle';
import {PROPOSED_MODULES,PROPOSED_COURSES,PROPOSED_COMPANY_ADDONS,PROPOSED_OTHER,OWNER_DECISIONS} from '../../../lib/proposed-catalog';
import LocalizedContent from '../../components/localization/server';
import '../../design-system/app-components.css';
/** Own domain + Stripe webhook health, data lifecycle, proposed catalog and owner decisions. */
export default async function OperationsPage(){
 const staff=await operationsStaff();if(!staff)notFound();
 const status=domainStatus(process.env);
 const {data:lastEvent}=await createAdminSupabase().from('stripe_webhook_events').select('event_type,processed_at').order('processed_at',{ascending:false}).limit(1).maybeSingle();
 const hours=lastEvent?Math.round((Date.now()-Date.parse(lastEvent.processed_at))/3600000):null;
 const list=(items:{key:string;label:string;scope:string}[])=><ul className="gds-row-list">{items.map(i=><li key={i.key}><span><strong>{i.label}</strong><small>{i.scope}</small></span></li>)}</ul>;
 const ready=status.checks.filter(c=>c.ok).length;
 return <LocalizedContent><main className="wrap gx-page gds-app">
  <header className="gx-heading"><p className="gx-eyebrow">Administración · Solo propietario</p><h1>Operación</h1>
   <p>Dominio, webhook de Stripe, ciclo de vida de datos y decisiones pendientes en un solo lugar.</p></header>
  <nav className="gds-link-grid" aria-label="Herramientas de operación">
   <Link href="/admin/operations/files">Recuperación de archivos privados</Link>
   <Link href="/admin/operations/monitoring">Monitoreo de operación y alertas</Link>
   <Link prefetch={false} href="/admin">Administración</Link>
   <Link prefetch={false} href="/admin/crm">CRM</Link>
   <Link prefetch={false} href="/admin/beta">Beta cerrada</Link>
  </nav>
  <section className="gds-kpis" aria-label="Resumen de operación">
   <div className="card gds-kpi"><span className="gds-kpi-label">Comprobaciones de dominio</span><strong className="gds-kpi-value">{ready} de {status.checks.length}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Último evento de Stripe</span><strong className="gds-kpi-value">{lastEvent?'hace '+hours+' h':'—'}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Decisiones pendientes</span><strong className="gds-kpi-value">{OWNER_DECISIONS.length}</strong></div>
  </section>
  <div className="gds-split">
  <div className="gds-split-main">
  <section className="card"><h2>Dominio propio y webhook de Stripe</h2>
   <p>Dominio actual: <strong translate="no">{status.host??'sin configurar'}</strong>{status.webhookUrl&&<> · Endpoint esperado: <code>{status.webhookUrl}</code></>}</p>
   <ul className="gds-row-list">{status.checks.map(c=><li key={c.key}><span>{c.label}</span><span className="gds-status-pill">{c.ok?'✅ Listo':'⏳ Pendiente'}</span></li>)}</ul>
   <p className="muted">Último evento de Stripe procesado: {lastEvent?<><code>{lastEvent.event_type}</code>, hace {hours} h</>:'ninguno registrado'}.</p>
   <details><summary>Pasos del cambio de dominio</summary><ol>{DOMAIN_CUTOVER_STEPS.map(s=><li key={s}>{s}</li>)}</ol></details></section>
  <section className="card"><h2>Decisiones pendientes del propietario</h2><ul className="gds-row-list">{OWNER_DECISIONS.map(d=><li key={d.key}><span><strong>{d.label}</strong><small>{d.detail}</small></span></li>)}</ul></section>
  <section className="card"><h2>Propuesto (sin aprobar ni vender)</h2><h3>14 módulos de contenido</h3>{list(PROPOSED_MODULES)}<h3>Cursos y detector</h3>{list(PROPOSED_COURSES)}<h3>3 complementos para empresas</h3>{list(PROPOSED_COMPANY_ADDONS)}<h3>Otros</h3>{list(PROPOSED_OTHER)}</section>
  </div>
  <aside className="gds-split-side">
  <section className="card"><h2>Ciclo de vida de datos</h2><p className="muted">El trabajo diario borra solo registros operativos vencidos:</p><ul className="gds-row-list">{DATA_LIFECYCLE.map(r=><li key={r.table}><span>{r.rule}</span><strong>{r.days} días</strong></li>)}</ul><p className="muted">No se borran automáticamente: {DATA_LIFECYCLE_EXCLUDED.join('; ')}.</p></section>
  </aside>
  </div>
 </main></LocalizedContent>;
}
