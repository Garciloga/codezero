import LocalizedServer from "../../../components/localization/server";
import {localeContext} from "../../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../../lib/localization/shared";
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {enterpriseModularPreviewEnabled} from '../../../../lib/enterprise-modular-preview-server';
import {enterpriseQaV2SeatRequestEnabled} from '../../../../lib/enterprise-qa-v2-seat-actions-server';
import {listCustomerQuotes} from '../../../../lib/enterprise-quote-customer-server';
import {readCompanyQaV2SeatLedger,type QaV2Ledger} from '../../../../lib/enterprise-qa-v2-seat-read-server';
import {QA_V2_STATUS_LABELS} from '../../../../lib/enterprise-qa-v2-seat-lifecycle.ts';
import styles from '../cotizador-modular/quote.module.css';
import V2SeatRequestForm from './v2-seat-request-form';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";

export const dynamic='force-dynamic';
export const metadata={title:'Ampliaciones de licencias · Garciloga',robots:{index:false,follow:false}};
const mxn=(c:number,tag="es-MX")=>new Intl.NumberFormat(tag,{style:'currency',currency:'MXN'}).format(c/100);
const when=(v:string|null|undefined,tag="es-MX")=>{if(!v)return '—';const d=new Date(v);
 return Number.isFinite(d.getTime())?d.toLocaleDateString(tag,{timeZone:'America/Mexico_City',dateStyle:'medium'}):'—';};

/** Company managers only (owner/admin of THIS organization). TEST only. */
export default async function SeatAmendmentsPage({params}:{params:Promise<{organizationId:string}>}){
  const {locale}=await localeContext();
 if(!enterpriseModularPreviewEnabled())notFound();
 const {organizationId}=await params;
 const ctx=await companyContext(organizationId);
 if(!ctx||!ctx.manager)notFound();
 const internal=await isPlatformInternalOrganization(organizationId);
 const enabled=enterpriseQaV2SeatRequestEnabled();
 let ledger:QaV2Ledger|null=null,failed=false,quoteIds:string[]=[];
 if(enabled&&!internal){
  try{
   ledger=await readCompanyQaV2SeatLedger(organizationId);
   quoteIds=(await listCustomerQuotes(organizationId)).items
    .filter(q=>q.state==='owner_approved').map(q=>q.quoteId);
  }catch{failed=true;}
 }
 const paid=ledger?.items.find(i=>i.status==='pagada');
 const term=ledger?.items[0]?.paidThrough;
 return <LocalizedServer><main className={styles.page}>
  <nav className={styles.breadcrumbs} aria-label="Ruta de navegación">
   <Link href={'/teams/'+organizationId}>Mi empresa</Link><span aria-hidden="true">/</span>
   <Link href={'/teams/'+organizationId+'/mi-plan'}>Mi plan</Link><span aria-hidden="true">/</span>
   <strong>Ampliaciones de licencias</strong>
  </nav>
  <header className={styles.hero}>
   <p className={styles.eyebrow}>Garciloga · Enterprise Modular</p>
   <header className="gx-heading"><h1>Ampliaciones sucesivas de licencias</h1></header>
   <p>Solicita más licencias dentro de tu anualidad vigente. Cada ampliación requiere tu consentimiento, la revisión de Dirección Garciloga y un pago verificado antes de reflejarse.</p>
  </header>
  {internal?<section className={styles.panel}><h2>Organización interna</h2><p>Exenta de cobros; no aplica.</p></section>:
   !enabled?<section className={styles.panel} role="status"><h2>No disponible todavía</h2><p className={styles.muted}>Las ampliaciones sucesivas están en certificación con Stripe Test. Tus licencias y contrato actuales no cambian.</p></section>:
   failed||!ledger?<section className={styles.panel} role="alert"><h2>No pudimos leer tu expediente</h2><p className={styles.muted}>No se muestra información parcial. Intenta más tarde.</p></section>:
   <div className={styles.layout}>
    <div className={styles.options}>
     <section className={styles.panel} aria-labelledby="hist">
      <h2 id="hist">Historial de solicitudes</h2>
      {ledger.items.length===0?<p className={styles.muted}>Aún no hay ampliaciones sucesivas registradas.</p>:
      <div className={styles.requestHistory}><ul>
       {ledger.items.map(i=><li key={i.requestId}>
        <span><strong>Ampliación #{i.sequence}: {i.oldSeats} → {i.newSeats} licencias</strong><br/>
         <small>Enviada {when(i.submittedAt,LANGUAGE_TAGS[locale])} · Máximo autorizado {mxn(i.approvedMaximumCents,LANGUAGE_TAGS[locale])}</small>
         {i.receipt&&<><br/><small>Factura {i.receipt.invoiceId} · {mxn(i.receipt.paidCents,LANGUAGE_TAGS[locale])} pagados el {when(i.receipt.paidAt,LANGUAGE_TAGS[locale])}</small></>}
         {i.review?.kind==='reject'&&i.review.reason&&<><br/><small>Motivo: <span translate="no">{i.review.reason}</span></small></>}
        </span>
        <strong aria-label={'Estado: '+QA_V2_STATUS_LABELS[i.status]}>{QA_V2_STATUS_LABELS[i.status]}</strong>
       </li>)}
      </ul></div>}
     </section>
     <section className={styles.panel} aria-labelledby="new">
      <h2 id="new">Solicitar una ampliación</h2>
      {ledger.hasOpenRequest?<p className={styles.notice} role="status">Ya tienes una solicitud en curso. Para evitar duplicados, espera a que se pague o se rechace antes de enviar otra.</p>:
       quoteIds.length!==1?<p className={styles.notice} role="status">Necesitas exactamente una cotización anual aprobada para solicitar ampliaciones.</p>:
       <V2SeatRequestForm organizationId={organizationId} quoteId={quoteIds[0]}
        minimumSeats={(paid?.newSeats??6)+1}/>}
     </section>
    </div>
    <aside className={styles.summary} aria-label="Resumen del contrato">
     <h2>Tu anualidad</h2>
     <dl>
      <div><dt>Licencias pagadas (último comprobante v2)</dt><dd>{paid?paid.newSeats:'Según primera ampliación'}</dd></div>
      <div><dt>Vigencia pagada hasta</dt><dd>{when(term,LANGUAGE_TAGS[locale])}</dd></div>
      <div><dt>Solicitudes registradas</dt><dd>{ledger.items.length}</dd></div>
     </dl>
     <p className={styles.muted}>El importe exacto lo calcula Stripe con la prorrata del periodo restante al momento de ejecutar. Nunca se cobra más que el máximo que autorizas. Las reducciones aplican al renovar, sin reembolsos ni retiro anticipado de accesos.</p>
    </aside>
   </div>}
  <p className={styles.disclaimer}>Entorno de prueba (Stripe Test). No se generan cobros reales ni se modifican contratos anteriores.</p>
 </main></LocalizedServer>;
}
