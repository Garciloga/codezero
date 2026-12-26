import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../../lib/supabase-server';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import LocalizedContent from '../../../../components/localization/server';
import {
 enterpriseQuoteReviewEnabled,reviewOwnerDetail,
 type ReviewDetail,type ReviewState
} from '../../../../../lib/enterprise-quote-owner-review-server';
import styles from '../cotizaciones.module.css';
import QuoteOwnerDecisionControls from '../quote-owner-decision-controls';
import {enterpriseQuoteOwnerActionsEnabled} from '../../../../../lib/enterprise-quote-owner-actions-server';
import {enterpriseOwnerTestEvidenceEnabled,readEnterpriseOwnerTestEvidence,type OwnerTestEvidence,enterpriseOwnerPaidTermsReadEnabled,readEnterpriseOwnerTestPaidTerms,type OwnerTestPaidTerm} from '../../../../../lib/enterprise-test-owner-evidence-server';
import {inspectEnterpriseActivationPreflight} from '../../../../../lib/enterprise-modular-activation-readiness.ts';
import {reviewEnterpriseQaRenewal} from '../../../../../lib/enterprise-modular-renewal-review.ts';
import {reviewEnterpriseQaSeatSettlement} from '../../../../../lib/enterprise-qa-seat-settlement-review.ts';
import {readEnterpriseOwnerContractReconciliation} from '../../../../../lib/enterprise-modular-owner-contract-review-server';
import {type ModularContractReconciliation} from '../../../../../lib/enterprise-modular-contract-reconciliation.ts';
import {enterpriseQaPaidActivationEnabled} from '../../../../../lib/enterprise-qa-paid-contract-activation-server';
import EnterpriseQaActivationControls from '../enterprise-qa-activation-controls';
import EnterpriseQaBaseCertificationControls from '../enterprise-qa-base-certification-controls';
import {enterpriseQaBaseCertificationEnabled,readEnterpriseQaBaseCertification,type QaBaseCertificationStatus} from '../../../../../lib/enterprise-qa-base-certification-server';
import {enterpriseQaSeatOwnerDecisionsEnabled,readEnterpriseQaOwnerSeatRequests,type EnterpriseQaOwnerSeatRequest} from '../../../../../lib/enterprise-qa-seat-request-server';
import {enterpriseQaSeatAmendmentEvidenceReadEnabled,listEnterpriseQaSeatAmendmentEvidence,type OwnerQaSeatAmendmentEvidence} from '../../../../../lib/enterprise-qa-seat-amendment-evidence-read-server';
import EnterpriseQaSeatOwnerReviewControls from '../enterprise-qa-seat-owner-review-controls';
import EnterpriseQaSeatTestExecutionControls from '../enterprise-qa-seat-test-execution-controls';
import {enterpriseQaSeatTestExecutionEnabled} from '../../../../../lib/enterprise-qa-seat-test-execution-server';
import {enterpriseQaPostAmendmentRenewalReadEnabled,readEnterpriseQaPostAmendmentRenewal} from '../../../../../lib/enterprise-qa-post-amendment-renewal-server';
import type {QaPostAmendmentRenewalReview} from '../../../../../lib/enterprise-qa-seat-renewal-continuity.ts';
import {assessEnterpriseQaLifecycle,type QaJourneyReport} from '../../../../../lib/enterprise-qa-test-lifecycle-certification.ts';
import {assessEnterpriseQaMultiSeatChain,type QaMultiSeatChainReport} from '../../../../../lib/enterprise-qa-multi-seat-chain-policy.ts';
import {enterpriseQaSeatDecreaseReadEnabled,readEnterpriseQaSeatDecreaseBoundary} from '../../../../../lib/enterprise-qa-seat-decrease-read-server';
import type {QaSeatDecreaseReview} from '../../../../../lib/enterprise-qa-seat-decrease-boundary-policy.ts';
import {enterpriseQaV2SeatRequestEnabled,enterpriseQaV2SeatOwnerReviewEnabled} from '../../../../../lib/enterprise-qa-v2-seat-actions-server';
import {enterpriseQaV2SeatExecutionEnabled} from '../../../../../lib/enterprise-qa-v2-seat-execution-server';
import {readOwnerQaV2SeatLedger} from '../../../../../lib/enterprise-qa-v2-seat-read-server';
import EnterpriseQaV2SeatPanel from '../enterprise-qa-v2-seat-panel';

export const dynamic='force-dynamic';
export const metadata={title:'Expediente de cotización · Garciloga',robots:{index:false,follow:false}};
const stateLabel:Record<ReviewState,string>={
 draft:'Borrador',submitted:'Pendiente de aprobación',
 owner_approved:'Aprobada comercialmente',rejected:'Rechazada',
 expired:'Vencida',superseded:'Sustituida'
};
const amount=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
const date=(v:string|null)=>{if(!v)return '—';const d=new Date(v);return Number.isFinite(d.getTime())?
 d.toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'—';};

export default async function OwnerQuoteDetail({params}:{
 params:Promise<{quoteId:string}>
}){
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 const {quoteId}=await params;
 if(!isUuid(quoteId))notFound();
 const enabled=enterpriseQuoteReviewEnabled();
 const ownerActionsEnabled=enterpriseQuoteOwnerActionsEnabled();
 const evidenceEnabled=enterpriseOwnerTestEvidenceEnabled();
 const paidTermsEnabled=enterpriseOwnerPaidTermsReadEnabled();
 const qaPaidActivationEnabled=enterpriseQaPaidActivationEnabled();
 const qaBaseCertificationEnabled=enterpriseQaBaseCertificationEnabled();
 const qaSeatReviewEnabled=enterpriseQaSeatOwnerDecisionsEnabled();
 const qaSeatTestExecutionEnabled=enterpriseQaSeatTestExecutionEnabled();
 const qaSeatAmendmentEvidenceEnabled=enterpriseQaSeatAmendmentEvidenceReadEnabled();
 const qaPostAmendmentRenewalEnabled=enterpriseQaPostAmendmentRenewalReadEnabled();
 const qaSeatDecreaseEnabled=enterpriseQaSeatDecreaseReadEnabled();
 let failed=false,detail:ReviewDetail|null=null;
 try{detail=await reviewOwnerDetail(quoteId);}catch(e){
  if(e instanceof Error&&e.message==='REVIEW_FORBIDDEN')notFound();
  failed=true;
 }
 if(enabled&&!failed&&!detail)notFound();
 let reconciliation:(ModularContractReconciliation&{legacyBillingReasons:readonly string[];requiresLegacyReview:boolean})|null=null;
 let reconciliationFailed=false;
 if(enabled&&detail?.amountVerified){
  try{reconciliation=await readEnterpriseOwnerContractReconciliation(quoteId);}
  catch{reconciliationFailed=true;}
 }
 let paidTerms:{items:OwnerTestPaidTerm[];truncated:boolean}|null=null;
 let paidTermsFailed=false;
 if(paidTermsEnabled&&detail){
  try{paidTerms=await readEnterpriseOwnerTestPaidTerms(quoteId,detail.quote.organizationId);}
  catch{paidTermsFailed=true;}
 }
 let qaSeatRequests:{items:EnterpriseQaOwnerSeatRequest[];truncated:boolean}|null=null;
 let qaSeatRequestsFailed=false;
 if(qaSeatReviewEnabled&&detail){
  try{qaSeatRequests=await readEnterpriseQaOwnerSeatRequests({
   organizationId:detail.quote.organizationId,quoteId
  });}catch{qaSeatRequestsFailed=true;}
 }
 let qaSeatAmendmentEvidence:OwnerQaSeatAmendmentEvidence[]=[];
 let qaSeatAmendmentEvidenceFailed=false;
 if(qaSeatAmendmentEvidenceEnabled&&detail&&qaSeatRequests){
  try{
   qaSeatAmendmentEvidence=await listEnterpriseQaSeatAmendmentEvidence({
    organizationId:detail.quote.organizationId,quoteId,
    requestIds:qaSeatRequests.items.map(x=>x.requestId)
   });
  }catch{qaSeatAmendmentEvidenceFailed=true;}
 }
 const amendmentByRequest=new Map(
  qaSeatAmendmentEvidence.map(x=>[x.requestId,x])
 );
 let postAmendmentRenewal:QaPostAmendmentRenewalReview|null=null;
 let postAmendmentRenewalFailed=false;
 if(qaPostAmendmentRenewalEnabled&&detail&&
    !qaSeatRequestsFailed&&!qaSeatAmendmentEvidenceFailed&&
    qaSeatAmendmentEvidence.length){
  // Never traverse arbitrary subscriptions or mix tenants.
  const latest=[...qaSeatAmendmentEvidence].sort((a,b)=>
   Date.parse(b.paidAt)-Date.parse(a.paidAt))[0];
  try{
   postAmendmentRenewal=await readEnterpriseQaPostAmendmentRenewal({
    organizationId:detail.quote.organizationId,quoteId,
    requestId:latest.requestId
   });
  }catch{postAmendmentRenewalFailed=true;}
 }
 let qaSeatDecreaseReview:QaSeatDecreaseReview|null=null;
 let qaSeatDecreaseFailed=false;
 if(detail&&qaSeatDecreaseEnabled&&qaSeatRequests&&!qaSeatRequestsFailed){
  const decrease=qaSeatRequests.items.find(x=>x.direction==='decrease');
  if(decrease){
   try{qaSeatDecreaseReview=await readEnterpriseQaSeatDecreaseBoundary({
    organizationId:detail.quote.organizationId,quoteId,
    requestId:decrease.requestId
   });}catch{qaSeatDecreaseFailed=true;}
  }
 }
 let qaV2Ledger:Awaited<ReturnType<typeof readOwnerQaV2SeatLedger>>|null=null;
 let qaV2LedgerFailed=false;
 if(detail&&enterpriseQaV2SeatRequestEnabled()){
  try{qaV2Ledger=await readOwnerQaV2SeatLedger(quoteId);}catch{qaV2LedgerFailed=true;}
 }
 let lifecycle:QaJourneyReport|null=null;
 if(detail&&qaPostAmendmentRenewalEnabled){
  const latestAmendment=[...qaSeatAmendmentEvidence]
   .sort((a,b)=>Date.parse(b.paidAt)-Date.parse(a.paidAt))[0];
  lifecycle=assessEnterpriseQaLifecycle({
   organizationId:detail.quote.organizationId,quoteId,
   quoteRevision:detail.quote.revision,
   ownerApproved:detail.quote.state==='owner_approved',
   amountVerified:detail.amountVerified,nowEpochMs:Date.now(),
   paidTerms:(paidTerms?.items??[]).map(t=>({
    invoiceId:t.invoiceId,subscriptionId:t.subscriptionId,
    organizationId:t.organizationId,quoteId:t.quoteId,
    quoteRevision:t.quoteRevision,
    kind:t.kind,seats:t.seats,pretaxCents:t.pretaxCents,
    taxCents:t.taxCents,totalCents:t.totalCents,paidThrough:t.paidThrough
   })),
   requests:(qaSeatRequests?.items??[]).map(r=>({
    requestId:r.requestId,organizationId:r.organizationId,
    quoteId:r.quoteId,quoteRevision:r.quoteRevision,
    subscriptionId:r.subscriptionId,oldSeats:r.oldSeats,
    requestedSeats:r.requestedSeats,direction:r.direction,
    paidThrough:r.paidThrough,status:r.status
   })),
   amendments:qaSeatAmendmentEvidence.map(a=>({
    requestId:a.requestId,organizationId:a.organizationId,
    quoteId:a.quoteId,quoteRevision:a.quoteRevision,
    subscriptionId:a.subscriptionId,annualInvoiceId:a.annualInvoiceId,
    invoiceId:a.invoiceId,oldSeats:a.oldSeats,
    requestedSeats:a.requestedSeats,paidAt:a.paidAt,
    amountDueCents:a.amountDueCents,amountPaidCents:a.amountPaidCents
   })),
   signedRenewal:postAmendmentRenewal?{
    state:postAmendmentRenewal.state,
    originalSeats:postAmendmentRenewal.originalAnnualSeats,
    updatedSeats:postAmendmentRenewal.verifiedAmendedSeats,
    invoiceId:postAmendmentRenewal.latestRenewalInvoiceId,
    requestId:latestAmendment?.requestId??null
   }:null,
   hasAllReadPermissions:paidTermsEnabled&&qaSeatReviewEnabled&&
    qaSeatAmendmentEvidenceEnabled&&qaPostAmendmentRenewalEnabled,
   anyReadError:paidTermsFailed||qaSeatRequestsFailed||
    qaSeatAmendmentEvidenceFailed||postAmendmentRenewalFailed||
    !paidTerms||!qaSeatRequests,
   inventoryTruncated:paidTerms?.truncated===true||
    qaSeatRequests?.truncated===true||qaSeatAmendmentEvidence.length>=25
  });
 }
 let multiSeatChain:QaMultiSeatChainReport|null=null;
 if(detail&&qaSeatReviewEnabled&&paidTermsEnabled&&
    qaSeatAmendmentEvidenceEnabled){
  multiSeatChain=assessEnterpriseQaMultiSeatChain({
   organizationId:detail.quote.organizationId,quoteId,
   quoteRevision:detail.quote.revision,
   annualTerms:(paidTerms?.items??[])
    .filter(t=>t.quoteRevision===detail.quote.revision)
    .map(t=>({
     invoiceId:t.invoiceId,subscriptionId:t.subscriptionId,
     organizationId:t.organizationId,quoteId:t.quoteId,
     quoteRevision:t.quoteRevision,priceId:t.priceId,
     seats:t.seats,paidThrough:t.paidThrough,kind:t.kind
    })),
   requests:(qaSeatRequests?.items??[])
    .filter(r=>r.quoteRevision===detail.quote.revision).map(r=>({
     requestId:r.requestId,organizationId:r.organizationId,quoteId:r.quoteId,
     quoteRevision:r.quoteRevision,subscriptionId:r.subscriptionId,
     priceId:r.priceId,
     oldSeats:r.oldSeats,requestedSeats:r.requestedSeats,
     paidThrough:r.paidThrough,direction:r.direction,status:r.status
    })),
   amendments:qaSeatAmendmentEvidence
    .filter(a=>a.quoteRevision===detail.quote.revision).map(a=>({
     invoiceId:a.invoiceId,annualInvoiceId:a.annualInvoiceId,
     eventId:a.eventId,requestId:a.requestId,
     organizationId:a.organizationId,quoteId:a.quoteId,
     quoteRevision:a.quoteRevision,subscriptionId:a.subscriptionId,
     oldSeats:a.oldSeats,requestedSeats:a.requestedSeats,
     paidAt:a.paidAt,amountDueCents:a.amountDueCents,
     amountPaidCents:a.amountPaidCents
    })),
   readsComplete:!paidTermsFailed&&!qaSeatRequestsFailed&&
    !qaSeatAmendmentEvidenceFailed&&!!paidTerms&&!!qaSeatRequests&&
    !paidTerms.truncated&&!qaSeatRequests.truncated&&
    qaSeatAmendmentEvidence.length<25
  });
 }
 let qaBaseCertification:QaBaseCertificationStatus|null=null;
 let qaBaseCertificationFailed=false;
 if(qaBaseCertificationEnabled&&detail?.amountVerified&&
    detail.quote.state==='owner_approved'&&detail.base==='enterprise'&&
    detail.bundle===null&&detail.modules.length===0){
  try{qaBaseCertification=await readEnterpriseQaBaseCertification(quoteId);}
  catch{qaBaseCertificationFailed=true;}
 }
 let evidence:{items:OwnerTestEvidence[];truncated:boolean}|null=null;
 let evidenceFailed=false;
 if(evidenceEnabled&&detail){
  try{evidence=await readEnterpriseOwnerTestEvidence(quoteId,detail.quote.organizationId);}
  catch{evidenceFailed=true;}
 }
 return <LocalizedContent><main className={styles.page}>
  <nav className={styles.breadcrumbs} aria-label="Ubicación">
   <Link href="/admin/direccion/cotizaciones">Cotizaciones modulares</Link>
   <span aria-hidden="true">/</span><strong>Expediente</strong>
  </nav>
  <header className={styles.hero}>
   <span className={styles.eyebrow}>{ownerActionsEnabled?'Dirección · Acciones controladas QA':'Dirección · Lectura solamente'}</span>
   <header className="gx-heading"><h1>Expediente comercial</h1></header>
   <p>Revisión de propuesta, consentimiento e historial sin generar cambios contractuales.</p>
  </header>
  {!enabled||failed?<section className={styles.card}>
    <h2>Expediente no disponible</h2>
    <p role="status">{failed?'La consulta segura no pudo completarse.':'La consulta de expedientes no está habilitada para este entorno.'}</p>
   </section>:detail&&<>
   <section className={styles.card}>
     <h2>{detail.quote.organizationName}</h2>
     <dl className={styles.details}>
      <div><dt>Estado</dt><dd>{stateLabel[detail.quote.state]}</dd></div>
      <div><dt>Folio</dt><dd className={styles.identifier}>{detail.quote.quoteId}</dd></div>
      <div><dt>Revisión vigente</dt><dd>{detail.quote.revision}</dd></div>
      <div><dt>Último movimiento</dt><dd>{date(detail.quote.updatedAt)}</dd></div>
      <div><dt>Fecha de caducidad</dt><dd>{date(detail.quote.expiresAt)}</dd></div>
     </dl>
   </section>
   <section className={styles.card}>
    <h2>Propuesta económica</h2>
    {!detail.amountVerified?<p role="alert">El contenido de esta revisión no coincide con el catálogo propuesto. Se ocultan los importes hasta reconciliar el expediente.</p>:
    <dl className={styles.details}>
     <div><dt>Plan</dt><dd>{detail.base}</dd></div>
     <div><dt>Bundle</dt><dd>{detail.bundle??'Sin bundle'}</dd></div>
     <div><dt>Licencias</dt><dd>{detail.seats}</dd></div>
     <div><dt>Módulos</dt><dd>{detail.modules.length?detail.modules.join(', '):'Sin módulos adicionales'}</dd></div>
     <div><dt>Pago anual propuesto</dt><dd><strong>{amount(detail.annualPrepayCents!)}</strong></dd></div>
    </dl>}
    <p className={styles.muted}>MXN, sin IVA. No incluye servicios externos ni consumos extraordinarios. El importe no acredita una factura pagada.</p>
   </section>
   <section className={styles.card}>
    <h2>Historial de autorizaciones</h2>
    {detail.history.length===0?<p>No hay historial disponible para este expediente.</p>:
    <ol className={styles.timeline}>{detail.history.map(e=><li key={e.revision}>
     <strong>Revisión {e.revision} · {stateLabel[e.state]}</strong>
     <span>{date(e.insertedAt)} · {e.actorKind==='platform_owner'?'Propietario de Garciloga':'Administración empresarial'}</span>
     <span>Evento: {e.eventKind}</span>
     {e.customerConsentAt&&<span>Consentimiento registrado: {date(e.customerConsentAt)}</span>}
     {e.ownerApprovedAt&&<span>Aprobación comercial registrada: {date(e.ownerApprovedAt)}</span>}
     {e.decisionReason&&<span>Motivo de rechazo: {e.decisionReason}</span>}
    </li>)}</ol>}
    {detail.historyTruncated&&<p className={styles.muted} role="status">Se muestran las últimas 25 revisiones; puede existir historial anterior.</p>}
   </section>
   {evidenceEnabled&&<section className={styles.card}>
    <h2>Comprobantes Stripe Test · Solo lectura</h2>
    <p className={styles.muted}>Estos eventos pertenecen exclusivamente al entorno de pruebas.
     Una factura marcada como pagada aquí no cobra dinero real ni activa licencias.</p>
    {evidenceFailed?<p role="alert">No fue posible verificar los comprobantes de prueba.</p>:
     !evidence||evidence.items.length===0?<p role="status">No hay comprobantes Stripe Test asociados a esta cotización.</p>:
     <ol className={styles.timeline}>{evidence.items.map(item=><li key={item.eventId}>
       <strong>{item.evidence==='paid_test'?'Factura pagada · TEST':
         item.evidence==='renewal_paid_test'?'Renovación anual pagada · TEST':
         item.evidence==='payment_failed_test'?'Pago fallido · TEST':
         item.evidence==='cancellation_scheduled_test'?'Cancelación programada · TEST':
         item.evidence==='cancellation_reversed_test'?'Cancelación revertida · TEST':
         item.evidence==='canceled_test'?'Suscripción cancelada · TEST':
         'Checkout observado · TEST'}</strong>
       <span>{date(item.recordedAt)} · {item.eventType}</span>
       <span>Evento <code>{item.eventId}</code></span>
       <span>Suscripción <code>{item.subscriptionId}</code></span>
       {item.invoiceId&&<span>Factura <code>{item.invoiceId}</code></span>}
       <span>Referencia anual previa a impuestos: {amount(item.expectedAnnualCents)}</span>
      </li>)}</ol>}
     {evidence?.truncated&&<p className={styles.muted}>Se muestran únicamente los últimos 25 comprobantes.</p>}
   </section>}
   {paidTermsEnabled&&<section className={styles.card}>
    <h2>Períodos anuales y facturas pagadas · TEST</h2>
    <p className={styles.muted}>Evidencia de prueba separada de los contratos y permisos reales.
     Incluye subtotal, impuestos verificados y fin del período registrado.</p>
    {paidTermsFailed?<p role="alert">No se pudieron validar los períodos de pago de prueba.</p>:
     !paidTerms||paidTerms.items.length===0?<p role="status">Sin períodos pagados de prueba registrados.</p>:
     <ol className={styles.timeline}>{paidTerms.items.map(term=><li key={term.eventId}>
      <strong>{term.kind==='renewal_paid_test'?'Renovación anual TEST':'Primera anualidad TEST'}</strong>
      <span>{term.seats} licencias · Hasta {date(term.paidThrough)}</span>
      <span>Factura <code>{term.invoiceId}</code></span>
      <span>Subtotal {amount(term.pretaxCents)} · Impuestos {amount(term.taxCents)}
       · Total {amount(term.totalCents)}</span>
      <span>Registrado: {date(term.recordedAt)}</span>
     </li>)}</ol>}
    {paidTerms?.truncated&&<p className={styles.muted}>Solo se muestran los últimos 15 períodos.</p>}
   </section>}
   {paidTermsEnabled&&evidenceEnabled&&<section className={styles.card}>
    <h2>Renovaciones e impagos · Diagnóstico QA</h2>
    <p className={styles.muted}>Lectura de comprobantes firmados del entorno de pruebas.
     No confirma el estado en tiempo real del proveedor ni cambia permisos,
     contratos, fechas de renovación o períodos de gracia.</p>
    {paidTermsFailed||evidenceFailed||!paidTerms||!evidence?
     <p role="alert">No se dispone de evidencia suficiente para revisar la renovación.
      No se debe inferir que la anualidad está al corriente.</p>:
     (()=>{
      try{
       const review=reviewEnterpriseQaRenewal({
        nowEpochMs:Date.now(),paidTerms:paidTerms.items,events:evidence.items,
        timelineTruncated:paidTerms.truncated||evidence.truncated
       });
       const label=review.state==='paid_period_current'?
        'Existe una anualidad de prueba pagada que aún no vence':
        review.state==='paid_period_expired'?
        'El último período pagado de prueba ya venció':
        review.state==='conflicting_evidence'?
        'Hay comprobantes que requieren conciliación manual':
        'No existe una anualidad pagada de prueba verificada';
       const reasonLabels:Record<string,string>={
        TIMELINE_TRUNCATED:'El historial mostrado está incompleto',
        MULTIPLE_SUBSCRIPTIONS_REQUIRE_RECONCILIATION:'Se observaron varias suscripciones',
        PAID_TERM_RECEIPT_NOT_IN_REVIEW_WINDOW:'No se pudo conciliar la anualidad con su evento pagado',
        COMPETING_PAID_TERMS:'Hay anualidades simultáneas incompatibles',
        FAILED_PAYMENT_REQUIRES_OWNER_REVIEW:'Hay pagos fallidos registrados después del último pago verificado',
        CANCELLATION_OBSERVED_VERIFY_PROVIDER:'Se observó una cancelación; confirmar con el proveedor',
        NO_VERIFIED_PAID_ANNUAL_TERM:'No consta una anualidad pagada',
        PAID_PERIOD_EXPIRED_REVIEW:'El período pagado registrado venció'
       };
       return <>
        <p role="status"><strong>{label}</strong></p>
        {review.paidThrough&&<p>Último período observado: hasta {date(review.paidThrough)}.</p>}
        {review.unresolvedFailedInvoices.length>0&&<p>
         Facturas con impago que necesitan revisión: {review.unresolvedFailedInvoices.length}.
        </p>}
        {review.reasons.length>0&&<ul>{review.reasons.map(reason=><li key={reason}>
         {reasonLabels[reason]??'Comprobante pendiente de revisión'}
        </li>)}</ul>}
        <p className={styles.muted}>{review.requiresOwnerReview?
         'Se requiere revisión del propietario antes de decidir sobre el contrato.':
         'Sin conflictos en la evidencia seleccionada; la aprobación final para venta y permisos sigue pendiente.'}
         {' '}La ventana de gracia no está aprobada; ninguna observación suspende ni concede licencias.</p>
       </>;
      }catch{
       return <p role="alert">Los comprobantes de prueba no pudieron conciliarse.
        Se requiere revisión manual, sin cambios de acceso.</p>;
      }
     })()}
   </section>}
   {multiSeatChain&&<section className={styles.card}>
    <h2>Continuidad de ampliaciones · Laboratorio QA</h2>
    <p className={styles.muted}>Conciliación cronológica de facturas TEST
     de una sola empresa, una sola anualidad y una revisión comercial.
     El registro actual permite una única ejecución por suscripción:
     ninguna ampliación adicional queda habilitada por este diagnóstico.</p>
    <p role="status"><strong>{
     multiSeatChain.state==='evidence_incomplete'?
      'Historial incompleto: no se certifica una cadena':
     multiSeatChain.state==='conflicting_evidence'?
      'Facturas o licencias inconsistentes: requiere revisión':
     multiSeatChain.state==='no_signed_annual'?
      'Todavía no existe anualidad TEST firmada':
     multiSeatChain.state==='awaiting_first_increase'?
      'Anualidad firmada; primera ampliación pendiente':
     multiSeatChain.state==='first_increase_paid_test'?
      'Una ampliación TEST conciliada; siguientes operaciones bloqueadas':
      'Secuencia histórica conciliada; ejecución múltiple todavía no disponible'
    }</strong></p>
    <p>Ampliaciones verificadas: {multiSeatChain.verifiedIncreases}.
     {' '}Licencias originales: {multiSeatChain.initialSeats??'—'}.
     {' '}Último número de licencias: {multiSeatChain.verifiedSeats??'—'}.</p>
    {multiSeatChain.invoiceIds.length>0&&
     <ol>{multiSeatChain.invoiceIds.map(id=><li key={id}>
      Comprobante TEST: <code>{id}</code>
     </li>)}</ol>}
    {multiSeatChain.blockers.length>0&&<p role="alert">
     Se detectaron referencias de otra empresa, anualidades diferentes,
     comprobantes repetidos, fechas o cantidades incoherentes,
     o información incompleta. No se habilita ninguna operación.
    </p>}
    <p className={styles.muted}>La próxima ampliación necesitará
     su propia reserva atómica, aprobación vigente y factura firmada.
     Este panel no realiza cobros ni concede accesos.</p>
   </section>}
   {lifecycle&&<section className={styles.card}>
    <h2>Certificación QA · Recorrido empresarial modular</h2>
    <p className={styles.muted}>Seis comprobaciones enlazadas al mismo expediente:
     aprobación, anualidad pagada, solicitud, revisión de Dirección,
     aumento facturado y renovación firmada. Es un contador de evidencia
     del laboratorio, no de desarrollo ni disponibilidad comercial.</p>
    <p role="status"><strong>{lifecycle.completed} de {lifecycle.total}
     {' '}etapas acreditadas · {lifecycle.verifiedPercent}% de evidencia QA</strong></p>
    {lifecycle.status==='evidence_incomplete'&&
     <p role="alert">Faltan permisos, hay datos truncados o falló una lectura.
      No puede certificarse este recorrido con información parcial.</p>}
    <ol className={styles.timeline}>
     {lifecycle.stages.map(stage=><li key={stage.key}>
      <strong>{stage.verified?'Verificada':'Pendiente'} · {({
       owner_quote:'Cotización y aprobación comercial',
       signed_annual:'Anualidad TEST pagada y firmada',
       customer_request:'Solicitud empresarial de aumento',
       owner_review:'Revisión del propietario',
       paid_increase:'Ampliación TEST facturada y conciliada',
       signed_renewal:'Renovación anual TEST con comprobante firmado'
      } as Record<string,string>)[stage.key]}</strong>
      <span>{stage.detail}</span>
     </li>)}
    </ol>
    <p className={styles.muted}>La certificación de este recorrido no activa
     licencias ni contratos Live. Las pruebas de aislamiento multiempresa,
     concurrencia y Stripe Test real se verifican por separado.</p>
   </section>}
   {qaPostAmendmentRenewalEnabled&&<section className={styles.card}>
    <h2>Renovación anual después de ampliar licencias · QA</h2>
    <p className={styles.muted}>Conciliación de solo lectura con Stripe Test.
     La anualidad inicial conserva su cantidad histórica; una renovación posterior
     necesita una factura de ciclo independiente y un nuevo comprobante firmado.
     Ningún resultado de esta sección puede cambiar licencias reales.</p>
    {qaSeatRequestsFailed||qaSeatAmendmentEvidenceFailed||postAmendmentRenewalFailed?
     <p role="alert">No se pudo conciliar la ampliación y su siguiente renovación.
      Revisar manualmente antes de usar cualquier evidencia de pago.</p>:
     !postAmendmentRenewal?
     <p role="status">Todavía no existe una ampliación pagada y verificada
      que permita estudiar una renovación posterior.</p>:
     <>
      <p role="status"><strong>{postAmendmentRenewal.state==='awaiting_next_renewal'?
       'La siguiente factura anual aún no se ha observado':
       postAmendmentRenewal.state==='provider_renewal_payment_pending'?
       'El proveedor muestra una renovación pendiente de pago':
       postAmendmentRenewal.state==='paid_renewal_requires_signed_ledger'?
       'Stripe Test muestra un pago anual: falta registrar su evento firmado por separado':
       postAmendmentRenewal.state==='paid_renewal_recorded_test'?
       'Renovación anual TEST registrada con evento firmado y período conciliado':
       'Existen diferencias que deben resolverse antes de reconocer la renovación'}</strong></p>
      <p>Licencias de la anualidad inicial: {postAmendmentRenewal.originalAnnualSeats}.
       {' '}Licencias de la ampliación TEST: {postAmendmentRenewal.verifiedAmendedSeats}.</p>
      {postAmendmentRenewal.latestRenewalInvoiceId&&<p>Factura del nuevo ciclo:
       {' '}<code>{postAmendmentRenewal.latestRenewalInvoiceId}</code></p>}
      {postAmendmentRenewal.blockers.length>0&&<ul>
       {postAmendmentRenewal.blockers.map(x=><li key={x}>{({
        QA_RENEWAL_PROVIDER_IDENTITY_CHANGED:'La empresa, cotización o solicitud no coincide con Stripe',
        QA_RENEWAL_PROVIDER_NOT_ACTIVE_OR_PENDING:'La suscripción no está activa o tiene cambios pendientes',
        QA_RENEWAL_ANNUAL_PRICE_INVALID:'La tarifa anual o moneda no coincide con la contratación TEST',
        QA_RENEWAL_SEATS_DIVERGED_FROM_PAID_AMENDMENT:'La cantidad actual no coincide con la ampliación pagada',
        QA_RENEWAL_PERIOD_INVALID:'El período anual del proveedor no es válido',
        QA_RENEWAL_INVOICE_IDENTITY_CONFLICT:'La factura no pertenece a la misma suscripción o se reutilizó',
        QA_RENEWAL_INVOICE_UNEXPECTED_REASON:'La factura más reciente no corresponde a un ciclo anual reconocido',
        QA_RENEWAL_INVOICE_TOTAL_INVALID:'El importe, impuestos o período de la renovación no se conciliaron',
        QA_RENEWAL_SUBTOTAL_DIFFERS_FROM_NEW_SEATS:'El subtotal anual no coincide con las licencias ampliadas',
        QA_RENEWAL_CREATED_BEFORE_AMENDMENT:'La renovación tiene una fecha anterior a la ampliación',
        QA_RENEWAL_SIGNED_EVENT_AND_DISTINCT_LEDGER_REQUIRED:'Hace falta registrar un nuevo evento Stripe firmado, sin reutilizar el contrato original',
        QA_RENEWAL_SIGNED_LEDGER_CONFLICT:'El libro de renovaciones TEST no coincide con el proveedor y el expediente original'
       } as Record<string,string>)[x]??'Evidencia de renovación pendiente de revisión'}</li>)}
      </ul>}
      <p className={styles.muted}>No concede, revoca ni suspende derechos;
       la verificación de pago en el proveedor no sustituye la validación
       contractual ni fiscal.</p>
     </>}
   </section>}
   {qaSeatDecreaseEnabled&&<section className={styles.card}>
    <h2>Reducción de licencias al finalizar la anualidad · QA</h2>
    <p className={styles.muted}>La reducción se evalúa para el próximo
     límite anual, nunca durante el período ya pagado.
     La solicitud no devuelve importes ni revoca accesos por sí sola.</p>
    {qaSeatRequestsFailed||qaSeatDecreaseFailed?
     <p role="alert">No se pudo comprobar el contrato y el historial
      de autorización. La reducción está bloqueada.</p>:
     !qaSeatDecreaseReview?
      <p role="status">No hay solicitudes de reducción para este expediente.</p>:
      <>
       <p role="status"><strong>{qaSeatDecreaseReview.state==='eligible_for_future_boundary_review'?
        'Revisión preparada para el vencimiento anual':
        qaSeatDecreaseReview.state==='awaiting_owner_approval'?
        'Pendiente de autorización del propietario':
        qaSeatDecreaseReview.state==='renewal_boundary_requires_fresh_approval'?
        'Período cumplido: requiere nueva confirmación y cotización':
        'Existen diferencias que impiden programar la reducción'}</strong></p>
       <p>Licencias actuales: {qaSeatDecreaseReview.originalSeats}.
        {' '}Licencias solicitadas: {qaSeatDecreaseReview.requestedSeats}.</p>
       {qaSeatDecreaseReview.candidateEffectiveAtEpochMs&&
        <p>Fecha más temprana para revisión:
         {' '}{date(new Date(qaSeatDecreaseReview.candidateEffectiveAtEpochMs).toISOString())}</p>}
       {qaSeatDecreaseReview.blockers.length>0&&<ul>
        {qaSeatDecreaseReview.blockers.map(x=><li key={x}>{
         ({
          QA_SEAT_DECREASE_CUSTOMER_CONSENT_REQUIRED:'No existe constancia de consentimiento empresarial',
          QA_SEAT_DECREASE_PAID_ANNUAL_INVOICE_REQUIRED:'Falta la anualidad TEST pagada y firmada',
          QA_SEAT_DECREASE_OWNER_APPROVAL_REQUIRED:'Falta autorización de Dirección distinta del solicitante',
          QA_SEAT_DECREASE_TENANT_OR_QUOTE_MISMATCH:'La empresa o cotización no coincide con Stripe',
          QA_SEAT_DECREASE_PROVIDER_NOT_STABLE:'La suscripción está pendiente, cancelada o no es TEST',
          QA_SEAT_DECREASE_ANNUAL_PRICE_OR_SEATS_CHANGED:'Tarifa, moneda o número de licencias diferente',
          QA_SEAT_DECREASE_PAID_TERM_NOT_CURRENT:'El período pagado no coincide con el proveedor',
          QA_SEAT_DECREASE_FRESH_RENEWAL_APPROVAL_REQUIRED:'En la renovación se requiere nuevo consentimiento y aprobación'
         } as Record<string,string>)[x]??'Se requiere reconciliación de evidencia'
        }</li>)}
       </ul>}
       <p className={styles.muted}>No se ha programado una actualización de Stripe;
        la fecha indicada es solamente una referencia para revisión manual.</p>
      </>}
   </section>}
   {qaSeatReviewEnabled&&<section className={styles.card}>
    <h2>Cambios de licencias pendientes · QA</h2>
    <p className={styles.muted}>Solo revisión de solicitudes empresariales de prueba.
     Aprobar aquí no modifica el contrato, la suscripción ni los accesos.</p>
    {qaSeatRequestsFailed||!qaSeatRequests?
     <p role="alert">No fue posible consultar el registro de cambios; las decisiones permanecen bloqueadas.</p>:
     qaSeatRequests.items.length===0?
     <p role="status">Todavía no hay solicitudes de cambio de licencias en este expediente.</p>:
     <ol className={styles.timeline}>{qaSeatRequests.items.map(item=><li key={item.requestId}>
      <strong>{item.direction==='increase'?'Aumento':'Reducción'} · {item.oldSeats} → {item.requestedSeats} licencias</strong>
      <span>Solicitud <code>{item.requestId.slice(0,8)}</code> · {date(item.submittedAt)}</span>
      <span>Período de prueba pagado hasta: {date(item.paidThrough)}</span>
      {qaSeatAmendmentEvidenceEnabled&&(
       qaSeatAmendmentEvidenceFailed?
       <p role="alert">No se pudieron consultar facturas de ampliación TEST para este expediente.</p>:
       amendmentByRequest.has(item.requestId)?
       <p className={styles.muted}>
        <strong>Factura de ampliación Stripe TEST registrada:</strong>{' '}
        <code>{amendmentByRequest.get(item.requestId)!.invoiceId}</code>.
        {' '}Pago TEST registrado: {amount(amendmentByRequest.get(item.requestId)!.amountPaidCents)}.
        {' '}No es un cargo Live ni autoriza cambios de licencias.
       </p>:
       <p className={styles.muted}>Sin factura adicional TEST firmada registrada para esta solicitud.</p>
      )}
      {(()=>{
       try{
        const paidUntil=Date.parse(item.paidThrough);
        const matchedAnnualTerm=paidTermsEnabled&&!paidTermsFailed&&paidTerms!==null&&
         !paidTerms.truncated?paidTerms.items.find(term=>
          term.subscriptionId===item.subscriptionId&&term.seats===item.oldSeats&&
          Date.parse(term.paidThrough)>=paidUntil):undefined;
        const observed=qaSeatAmendmentEvidenceEnabled&&!qaSeatAmendmentEvidenceFailed?
         amendmentByRequest.get(item.requestId):undefined;
        const matching=observed&&observed.organizationId===item.organizationId&&
         observed.quoteId===item.quoteId&&
         observed.quoteRevision===item.quoteRevision&&
         observed.subscriptionId===item.subscriptionId&&
         observed.oldSeats===item.oldSeats&&
         observed.requestedSeats===item.requestedSeats;
        const result=reviewEnterpriseQaSeatSettlement({
         request:{
          organizationId:item.organizationId,quoteId:item.quoteId,
          quoteRevision:item.quoteRevision,requestId:item.requestId,
          subscriptionId:item.subscriptionId,currentSeats:item.oldSeats,
          requestedSeats:item.requestedSeats,paidThroughEpochMs:paidUntil,
          direction:item.direction,reviewStatus:item.status
         },
         nowEpochMs:Date.now(),
         currentAnnualPaidTermVerified:Boolean(matchedAnnualTerm),
         verifiedAnnualInvoiceId:matchedAnnualTerm?.invoiceId??null,
         tenantSubscriptionVerified:false,
         legacyContractsReconciled:false,
         // Immutable QA evidence was verified on receipt, not revalidated
         // against the provider in this request. Other safety gates stay
         // false, so no Live entitlement can ever be inferred here.
         amendmentInvoice:matching&&observed?{
          organizationId:observed.organizationId,quoteId:observed.quoteId,
          quoteRevision:observed.quoteRevision,requestId:observed.requestId,
          eventId:observed.eventId,invoiceId:observed.invoiceId,
          originalAnnualInvoiceId:observed.annualInvoiceId,
          subscriptionId:observed.subscriptionId,billingReason:'subscription_update',
          currency:'mxn',livemode:false,paid:true,invoiceStatus:'paid',
          invoiceAmountDueCents:observed.amountDueCents,
          amountPaidCents:observed.amountPaidCents,remainingCents:0,
          invoiceTaxCents:observed.taxCents,taxVerified:true,
          signedEventVerified:true,providerInvoiceVerified:true,
          updatedSubscriptionSeatCount:observed.requestedSeats
         }:null
        });
        const labels:Record<string,string>={
         OWNER_QA_APPROVAL_MISSING:'Pendiente de aprobación del propietario para revisión QA',
         PAID_ANNUAL_TERM_EXPIRED:'La anualidad TEST indicada venció',
         CURRENT_ANNUAL_INVOICE_NOT_VERIFIED:'La evidencia anual TEST actual no está completa',
         TENANT_PROVIDER_SUBSCRIPTION_NOT_VERIFIED:'Falta reconfirmar la suscripción con Stripe TEST',
         LEGACY_CONTRACT_RECONCILIATION_REQUIRED:'Conciliar el contrato y las licencias anteriores',
         SEPARATE_AMENDMENT_INVOICE_REQUIRED:'El aumento necesita una factura adicional distinta, pagada y firmada'
        };
        return <div className={styles.muted}>
         <span><strong>Conciliación de cambio:</strong> {item.direction==='increase'?
          matching?'Factura adicional TEST registrada; pendiente de conciliación de contrato y proveedor':
          'Factura adicional por aumento pendiente de verificar':
          'Reducción prevista al cierre anual, sin aplicación automática'}</span>
         <ul>{result.blockers.map(blocker=><li key={blocker}>
          {labels[blocker]??'Evidencia adicional de conciliación requerida'}
         </li>)}</ul>
         <span>Ninguna factura anual TEST sustituye el comprobante específico del aumento;
          este diagnóstico no puede aplicar licencias.</span>
        </div>;
       }catch{
        return <p role="alert" className={styles.muted}>
         No fue posible verificar la coherencia de esta solicitud. La operación permanece bloqueada.
        </p>;
       }
      })()}
      {item.status==='submitted'?
       <EnterpriseQaSeatOwnerReviewControls requestId={item.requestId}
        organizationId={item.organizationId} quoteId={item.quoteId}
        oldSeats={item.oldSeats} requestedSeats={item.requestedSeats}
        estimateCents={item.estimateCents}/>:
       <span>{item.status==='rejected'?'Solicitud rechazada':
        'Aprobación de revisión QA registrada, sin efectos de cobro'}</span>}
      {qaSeatTestExecutionEnabled&&
       item.status==='approved_for_qa_review'&&
       item.direction==='increase'&&
       item.estimateCents!==null&&item.estimateCents>0&&
       !amendmentByRequest.has(item.requestId)&&
       <EnterpriseQaSeatTestExecutionControls
        requestId={item.requestId} organizationId={item.organizationId}
        quoteId={item.quoteId} fromSeats={item.oldSeats}
        toSeats={item.requestedSeats} estimateCents={item.estimateCents}/>}
     </li>)}</ol>}
    {qaSeatRequests?.truncated&&<p className={styles.muted}>
     Se muestran las últimas 25 solicitudes; el historial completo se conserva en QA.
    </p>}
   </section>}
   {qaBaseCertificationFailed&&<section className={styles.card}>
    <h2>Certificación del catálogo · QA</h2>
    <p role="alert">No fue posible validar el catálogo; la certificación permanece bloqueada.</p>
   </section>}
   {qaBaseCertification&&<EnterpriseQaBaseCertificationControls
     quoteId={detail.quote.quoteId} initialState={qaBaseCertification.state}/>}
   {qaPaidActivationEnabled&&detail.amountVerified&&
    detail.quote.state==='owner_approved'&&paidTermsEnabled&&!paidTermsFailed&&
    <EnterpriseQaActivationControls
     organizationId={detail.quote.organizationId}
     quoteId={detail.quote.quoteId}
     revision={detail.quote.revision}
     paidInvoices={(paidTerms?.items??[]).map(x=>({
      invoiceId:x.invoiceId,totalCents:x.totalCents,seats:x.seats
     }))}/>}
   {detail.amountVerified&&<section className={styles.card}>
    <h2>Conciliación de derechos existentes</h2>
    <p className={styles.muted}>Revisión sin escrituras ni cambios a contratos. Los accesos
     actuales no se sustituyen automáticamente por los módulos de la propuesta.</p>
    {reconciliationFailed?<p role="alert">No se pudo comprobar el historial de derechos actuales.
     La contratación debe permanecer bloqueada.</p>:
     !reconciliation?<p>La conciliación requiere una cotización válida y autorización de Dirección.</p>:
     <>
      <p>Derechos vigentes a conservar: <strong>{reconciliation.preservedEntitlements.length}</strong>.
       Módulos pendientes de certificación: <strong>{reconciliation.candidates.filter(x=>!x.certified).length}</strong>.</p>
      {reconciliation.requiresLegacyReview&&<p role="status" className={styles.muted}>
       Se detectó un contrato, pedido o suscripción anterior que requiere conciliación antes
       de ofrecer un nuevo Checkout: {reconciliation.legacyBillingReasons.join(', ')}.
       No se cobrará dos veces ni se perderán derechos vigentes.
      </p>}
      <ul>{reconciliation.candidates.map(candidate=><li key={candidate.sourceModule}>
       <strong>{candidate.sourceModule}</strong>
       <span> · {candidate.existingCatalogKey??'Sin clave contractual vigente'}</span>
       <span> · Certificación de venta y acceso pendiente</span>
      </li>)}</ul>
      <p className={styles.muted}>Este diagnóstico nunca concede permisos por sí solo.
       La activación explícita de QA exige una factura verificada y cada mapeo certificado.
       Los contratos y permisos existentes siguen siendo fuentes protegidas.</p>
     </>}
   </section>}
   {detail.amountVerified&&<section className={styles.card}>
    <h2>Preparación de licencias y módulos</h2>
    <p className={styles.muted}>Diagnóstico comercial de solo lectura. Esta cotización
     no modifica el contrato vigente ni concede acceso a funcionalidades.</p>
    {(()=>{
     const preflight=inspectEnterpriseActivationPreflight({
      moduleKeys:detail.modules,hasVerifiedLivePayment:false,
      fiscalPolicyApproved:false,legacyMigrationReviewed:false,
      productionCatalogCertified:false
     });
     return <>
      <p className={styles.muted}>Bloqueos abiertos: {preflight.blockers.length}.
       La activación sigue deshabilitada hasta que Dirección valide cada módulo,
       impuestos, contratos anteriores y pago real.</p>
      <ul>{preflight.moduleGaps.map(item=><li key={item.module}>
       <strong>{item.module}</strong> · {item.mappingStatus}
       {item.gaps.length>0&&<span> · {item.gaps.length} verificaciones funcionales pendientes</span>}
      </li>)}</ul>
     </>;
    })()}
   </section>}
   <section className={styles.card}>
    <h2>Acciones comerciales</h2>
    {ownerActionsEnabled&&detail.amountVerified&&detail.quote.state==='submitted'&&
      Date.parse(detail.quote.expiresAt)>Date.now()?
     <QuoteOwnerDecisionControls quoteId={detail.quote.quoteId} revision={detail.quote.revision}/>:
     <p role="status">Aprobar y rechazar permanecen deshabilitados hasta que el esquema, los permisos, las transacciones y las pruebas de QA estén verificados, o cuando la cotización ya no puede decidirse.</p>}
    <p className={styles.muted}>Una cotización aprobada no crea cobros, no renueva contratos y no habilita módulos automáticamente.</p>
   </section>
   {qaV2LedgerFailed&&<section className={styles.card} role="alert"><h2>Ampliaciones v2</h2><p>No se pudo leer el expediente v2; no se muestra información parcial.</p></section>}
   {qaV2Ledger&&<EnterpriseQaV2SeatPanel ledger={qaV2Ledger} quoteId={quoteId}
     reviewEnabled={enterpriseQaV2SeatOwnerReviewEnabled()&&detail.quote.state==='owner_approved'}
     executionEnabled={enterpriseQaV2SeatExecutionEnabled()&&detail.quote.state==='owner_approved'}/>}
  </>}
 </main></LocalizedContent>;
}
