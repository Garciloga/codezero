import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {domainStatus,DOMAIN_CUTOVER_STEPS} from '../../../lib/custom-domain';
import {DATA_LIFECYCLE,DATA_LIFECYCLE_EXCLUDED} from '../../../lib/data-lifecycle';
import {PROPOSED_MODULES,PROPOSED_COURSES,PROPOSED_COMPANY_ADDONS,PROPOSED_OTHER,OWNER_DECISIONS} from '../../../lib/proposed-catalog';
import LocalizedContent from '../../components/localization/server';
/** Own domain + Stripe webhook health, data lifecycle, proposed catalog and owner decisions. */
export default async function OperationsPage(){
 const staff=await operationsStaff();if(!staff)notFound();
 const status=domainStatus(process.env);
 const {data:lastEvent}=await createAdminSupabase().from('stripe_webhook_events').select('event_type,processed_at').order('processed_at',{ascending:false}).limit(1).maybeSingle();
 const hours=lastEvent?Math.round((Date.now()-Date.parse(lastEvent.processed_at))/3600000):null;
 const list=(items:{key:string;label:string;scope:string}[])=><ul>{items.map(i=><li key={i.key}><strong>{i.label}</strong>: {i.scope}</li>)}</ul>;
 return <LocalizedContent><main className="wrap">
  <header className="gx-heading"><h1>Operación</h1></header><p><Link href="/admin/operations/files">Recuperación de archivos privados</Link></p><p><Link href="/admin/operations/monitoring">Monitoreo de operación y alertas</Link></p><p><Link prefetch={false} href="/admin">Administración</Link> · <Link prefetch={false} href="/admin/crm">CRM</Link> · <Link prefetch={false} href="/admin/beta">Beta cerrada</Link></p>
  <section className="card"><h2>Dominio propio y webhook de Stripe</h2>
   <p>Dominio actual: <strong translate="no">{status.host??'sin configurar'}</strong>{status.webhookUrl&&<> · Endpoint esperado: <code>{status.webhookUrl}</code></>}</p>
   <ul>{status.checks.map(c=><li key={c.key}>{c.ok?'✅':'⏳'} {c.label}</li>)}</ul>
   <p>Último evento de Stripe procesado: {lastEvent?<><code>{lastEvent.event_type}</code>, hace {hours} h</>:'ninguno registrado'}.</p>
   <h3>Pasos del cambio de dominio</h3><ol>{DOMAIN_CUTOVER_STEPS.map(s=><li key={s}>{s}</li>)}</ol></section>
  <section className="card"><h2>Ciclo de vida de datos</h2><p>El trabajo diario borra solo registros operativos vencidos:</p><ul>{DATA_LIFECYCLE.map(r=><li key={r.table}>{r.rule}: {r.days} días</li>)}</ul><p className="muted">No se borran automáticamente: {DATA_LIFECYCLE_EXCLUDED.join('; ')}.</p></section>
  <section className="card"><h2>Propuesto (sin aprobar ni vender)</h2><h3>14 módulos de contenido</h3>{list(PROPOSED_MODULES)}<h3>Cursos y detector</h3>{list(PROPOSED_COURSES)}<h3>3 complementos para empresas</h3>{list(PROPOSED_COMPANY_ADDONS)}<h3>Otros</h3>{list(PROPOSED_OTHER)}</section>
  <section className="card"><h2>Decisiones pendientes del propietario</h2><ul>{OWNER_DECISIONS.map(d=><li key={d.key}><strong>{d.label}</strong>: {d.detail}</li>)}</ul></section>
 </main></LocalizedContent>;
}
