import styles from './cotizaciones.module.css';
import type {QaV2Ledger} from '../../../../lib/enterprise-qa-v2-seat-read-server';
import {QA_V2_STATUS_LABELS} from '../../../../lib/enterprise-qa-v2-seat-lifecycle.ts';
import {V2SeatReviewControls,V2SeatTestExecutionControls} from './enterprise-qa-v2-seat-controls';

const mxn=(c:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(c/100);
const when=(v:string|null|undefined)=>{if(!v)return '—';const d=new Date(v);
 return Number.isFinite(d.getTime())?d.toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'—';};
const ALERTS:Record<string,string>={
 RECEIPT_WITHOUT_RESERVATION:'Comprobante sin reserva previa',
 RESERVATION_WITHOUT_APPROVAL:'Reserva sin aprobación',
 APPROVAL_AFTER_RESERVATION:'Aprobación posterior a la reserva',
 STALE_RECONCILIATION:'Reserva sin comprobante por más de 24 h: conciliar manualmente',
 REJECTED_BUT_RESERVED:'Solicitud rechazada con reserva'
};

/** Dirección inbox for v2 sequential increases of one quote. */
export default function EnterpriseQaV2SeatPanel(props:{ledger:QaV2Ledger&{organizationId:string};
 quoteId:string;reviewEnabled:boolean;executionEnabled:boolean}){
 const {ledger}=props;
 return <section className={styles.panel} aria-labelledby="v2seats">
  <h2 id="v2seats">Ampliaciones sucesivas v2 · QA</h2>
  <p>Tres autorizaciones separadas: (1) aprobación comercial, (2) prueba Stripe TEST, (3) cobro real — <strong>no disponible</strong>: requiere autorización expresa del propietario fuera de este entorno.</p>
  {ledger.items.length===0?<p>Sin solicitudes v2.</p>:<ul>
   {ledger.items.map(i=><li key={i.requestId}>
    <h3>#{i.sequence} · {i.oldSeats} → {i.newSeats} licencias · {QA_V2_STATUS_LABELS[i.status]}</h3>
    <dl>
     <div><dt>Máximo autorizado por la empresa</dt><dd>{mxn(i.approvedMaximumCents)}</dd></div>
     {i.reservation&&<div><dt>Importe reservado (vista previa Stripe)</dt><dd>{mxn(i.reservation.expectedCents)}</dd></div>}
     {i.receipt&&<div><dt>Comprobante firmado</dt><dd>{i.receipt.invoiceId} · {i.receipt.eventId} · {mxn(i.receipt.paidCents)} · {when(i.receipt.paidAt)}</dd></div>}
     <div><dt>Vigencia</dt><dd>{when(i.paidThrough)}</dd></div>
     <div><dt>Enviada</dt><dd>{when(i.submittedAt)}</dd></div>
     {i.review&&<div><dt>Revisión</dt><dd>{i.review.kind==='reject'?'Rechazada':'Aprobada'} · {when(i.review.reviewedAt)}{i.review.reason?' · '+i.review.reason:''}</dd></div>}
    </dl>
    {i.alerts.length>0&&<ul role="alert">{i.alerts.map(a=><li key={a}>⚠ {ALERTS[a]??a}</li>)}</ul>}
    {props.reviewEnabled&&!i.review&&<V2SeatReviewControls requestId={i.requestId} organizationId={ledger.organizationId} quoteId={props.quoteId}/>}
    {props.executionEnabled&&i.status==='aprobada'&&<V2SeatTestExecutionControls requestId={i.requestId}
      organizationId={ledger.organizationId} quoteId={props.quoteId}
      fromSeats={i.oldSeats} toSeats={i.newSeats} maximumCents={i.approvedMaximumCents}/>}
   </li>)}
  </ul>}
  {ledger.truncated&&<p>Mostrando las 50 solicitudes más recientes.</p>}
 </section>;
}
