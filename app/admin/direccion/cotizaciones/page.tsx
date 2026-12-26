import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import LocalizedContent from '../../../components/localization/server';
import {
 enterpriseQuoteReviewEnabled,reviewOwnerQueue,reviewState,
 type ReviewQueue,type ReviewState
} from '../../../../lib/enterprise-quote-owner-review-server';
import {
 enterpriseQaSeatDiagnosticsEnabled,readEnterpriseQaSeatDiagnostics
} from '../../../../lib/enterprise-qa-seat-diagnostics-server';
import type {QaSeatFixtureReadiness} from '../../../../lib/enterprise-qa-seat-readiness-policy.ts';
import styles from './cotizaciones.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Cotizaciones modulares · Dirección Garciloga',robots:{index:false,follow:false}};
const stateLabel:Record<ReviewState,string>={
 draft:'Borrador',submitted:'Pendiente de aprobación',
 owner_approved:'Aprobada comercialmente',rejected:'Rechazada',
 expired:'Vencida',superseded:'Sustituida'
};
const date=(v:string)=>{const d=new Date(v);return Number.isFinite(d.getTime())?
 d.toLocaleDateString('es-MX',{timeZone:'America/Mexico_City',day:'2-digit',month:'short',year:'numeric'}):'—';};

export default async function OwnerQuoteList({searchParams}:{
 searchParams:Promise<{estado?:string}>
}){
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 const filterValue=(await searchParams).estado??'';
 const filter=reviewState(filterValue);
 const enabled=enterpriseQuoteReviewEnabled();
 const seatDiagnosticsEnabled=enterpriseQaSeatDiagnosticsEnabled();
 let diagnostics:QaSeatFixtureReadiness|null=null;
 let diagnosticsFailed=false;
 let failed=false;
 let queue:ReviewQueue={ready:false,items:[],truncated:false};
 try{queue=await reviewOwnerQueue(filter);}catch(e){
  if(e instanceof Error&&e.message==='REVIEW_FORBIDDEN')notFound();
  failed=true;
 }
 if(enabled&&!failed&&seatDiagnosticsEnabled){
  try{diagnostics=await readEnterpriseQaSeatDiagnostics();}
  catch{diagnosticsFailed=true;}
 }
 return <LocalizedContent><main className={styles.page}>
  <nav className={styles.breadcrumbs} aria-label="Ubicación">
   <Link href="/admin/direccion">Dirección general</Link><span aria-hidden="true">/</span>
   <strong>Cotizaciones modulares</strong>
  </nav>
  <header className={styles.hero}>
   <span className={styles.eyebrow}>Solo propietario · Garciloga</span>
   <header className="gx-heading"><h1>Revisión de cotizaciones empresariales</h1></header>
   <p>Expedientes y solicitudes del modelo Enterprise Modular. Una aprobación comercial no cobra ni activa licencias.</p>
  </header>
  <section className={styles.card} aria-label="Estado de la integración">
   <h2>Estado operativo</h2>
   <p role="status">{failed?'No fue posible verificar los expedientes en este entorno.':
    !enabled?'La revisión de expedientes aún no está conectada a la base de datos de pruebas.':
    'Consulta habilitada exclusivamente en el entorno de pruebas autorizado.'}</p>
   <p className={styles.muted}>Este panel no incluye acciones de aprobar, rechazar, modificar contratos ni crear cobros. La activación exige reconciliación de esquema y QA.</p>
  </section>
  {enabled&&!failed&&seatDiagnosticsEnabled&&<section className={styles.card}>
   <h2>Laboratorio QA · Preparación de ampliación anual</h2>
   <p className={styles.muted}>Diagnóstico de solo lectura de Stripe TEST y anualidades verificadas en Supabase QA. No puede cobrar, autorizar ni modificar licencias.</p>
   {diagnosticsFailed||!diagnostics?
    <p role="alert">La comprobación del laboratorio falló; no se permite asumir que existe una suscripción apta.</p>:
    <>
     <p role="status">
      {diagnostics.status==='eligible_paid_annual_found'?
       'Hay al menos una anualidad TEST que coincide entre Stripe y el registro QA. Requiere aún las autorizaciones y pruebas completas.':
       diagnostics.status==='incomplete_inventory'?
       'Inventario parcial; todavía no puede certificarse la preparación.':
       'Falta completar la anualidad empresarial de prueba antes de ejecutar ampliaciones.'}
     </p>
     <dl className={styles.details}>
      <div><dt>Precios anuales TEST activos</dt><dd>{diagnostics.activeAnnualTestPrices}</dd></div>
      <div><dt>Suscripciones anuales empresariales TEST</dt><dd>{diagnostics.matchingAnnualSubscriptions}</dd></div>
      <div><dt>Anualidades TEST pagadas verificadas</dt><dd>{diagnostics.paidAnnualTerms}</dd></div>
      <div><dt>Bases que coinciden en ambos sistemas</dt><dd>{diagnostics.eligibleFoundations}</dd></div>
     </dl>
     {diagnostics.blockers.length>0&&<ul className={styles.timeline}>
      {diagnostics.blockers.map(code=><li key={code}>
       {({
        QA_FIXTURE_INVENTORY_INCOMPLETE:'La consulta no abarca todo el inventario; requiere revisión adicional.',
        QA_ANNUAL_MXN_TEST_PRICE_MISSING:'No existe tarifa anual MXN activa en Stripe TEST.',
        QA_ANNUAL_ENTERPRISE_TEST_SUBSCRIPTION_MISSING:'Falta una suscripción anual Enterprise Modular activa en Stripe TEST.',
        QA_SIGNED_PAID_ANNUAL_TERM_MISSING:'Falta un período anual pagado verificado mediante webhook firmado.',
        QA_PROVIDER_AND_LEDGER_NOT_RECONCILED:'La suscripción TEST no coincide con empresa, cotización, asientos y período en Supabase.'
       } as Record<string,string>)[code]??'Bloqueo de verificación adicional.'}
      </li>)}
     </ul>}
    </>}
  </section>}
  {enabled&&!failed&&<section className={styles.card}>
   <div className={styles.topline}><h2>Solicitudes recientes</h2><span>{queue.items.length} mostradas{queue.truncated?' (lista parcial)':''}</span></div>
   <nav className={styles.filters} aria-label="Filtrar solicitudes">
    <Link href="/admin/direccion/cotizaciones" aria-current={!filter?'page':undefined}>Todas</Link>
    <Link href="/admin/direccion/cotizaciones?estado=submitted" aria-current={filter==='submitted'?'page':undefined}>Pendientes</Link>
    <Link href="/admin/direccion/cotizaciones?estado=owner_approved" aria-current={filter==='owner_approved'?'page':undefined}>Aprobadas</Link>
    <Link href="/admin/direccion/cotizaciones?estado=rejected" aria-current={filter==='rejected'?'page':undefined}>Rechazadas</Link>
   </nav>
   {queue.items.length===0?<p className={styles.muted}>No hay cotizaciones registradas para este filtro. Esto no acredita ausencia de solicitudes en otros sistemas.</p>:
   <div className={styles.scroll} role="region" tabIndex={0} aria-label="Tabla de cotizaciones">
    <table className={styles.table}>
     <thead><tr><th scope="col">Organización</th><th scope="col">Estado</th><th scope="col">Revisión</th><th scope="col">Actualización</th><th scope="col">Acción</th></tr></thead>
     <tbody>{queue.items.map(q=><tr key={q.quoteId}>
       <td><strong>{q.organizationName}</strong><small>{q.quoteId.slice(0,8)}</small></td>
       <td>{stateLabel[q.state]}</td><td>{q.revision}</td>
       <td>{date(q.updatedAt)}</td>
       <td><Link href={'/admin/direccion/cotizaciones/'+q.quoteId}>Ver expediente</Link></td>
      </tr>)}</tbody>
    </table>
   </div>}
   {queue.truncated&&<p role="status" className={styles.muted}>Mostrando únicamente las 25 solicitudes más recientes; los datos no representan el total.</p>}
  </section>}
 </main></LocalizedContent>;
}
