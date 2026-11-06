'use client';
import {useRef,useState} from 'react';
import styles from './quote.module.css';

type Estimate={
 kind:'increase'|'decrease'|'unchanged';
 effectiveAt:string;currentSeats:number;requestedSeats:number;
 providerProrationCents:number|null;currency:'mxn';
 checkoutRequestKey:string;checkoutSessionId:string;subscriptionId:string;
 stripePriceId:string;quoteRevision:number;
 requiresCustomerConsent:boolean;requiresOwnerApproval:boolean;
 requiresVerifiedInvoice:boolean;requiresContractReconciliation:boolean;
 readinessBlockers:readonly string[];
 executesBilling:false;grantsEntitlements:false;
};
const money=(cents:number)=>new Intl.NumberFormat('es-MX',{
 style:'currency',currency:'MXN'
}).format(cents/100);

/** Authenticated manager preview. Never mutates a plan or charges a card. */
export default function TestSeatPreviewControls(props:{
 organizationId:string;quoteId:string;originalSeats:number;
 qaSeatRequestsEnabled:boolean;
}){
 const [target,setTarget]=useState(props.originalSeats+1);
 const [busy,setBusy]=useState(false);
 const [result,setResult]=useState<Estimate|null>(null);
 const [message,setMessage]=useState<string|null>(null);
 const [consent,setConsent]=useState(false);
 const [submitted,setSubmitted]=useState<string|null>(null);
 const attempt=useRef<{key:string;requestId:string;operationKey:string}|null>(null);
 async function check(){
  if(busy||!Number.isSafeInteger(target)||target<5||target>100000)return;
  setBusy(true);setMessage(null);setResult(null);
  setConsent(false);setSubmitted(null);attempt.current=null;
  const form=new FormData();
  form.set('organization_id',props.organizationId);
  form.set('quote_id',props.quoteId);
  form.set('target_seats',String(target));
  try{
   const response=await fetch('/api/enterprise-modular/test-seat-preview',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409
     ?'El pago de prueba aún no está verificado o existe más de una suscripción de prueba.'
     :'No se pudo verificar esta simulación en Stripe Test.');return;
   }
   const estimate=await response.json() as Estimate;
   if(estimate.executesBilling!==false||estimate.grantsEntitlements!==false||
      estimate.currency!=='mxn'||estimate.requestedSeats!==target){
    setMessage('La respuesta no corresponde a una simulación segura.');
    return;
   }
   setResult(estimate);
  }catch{setMessage('No fue posible consultar Stripe Test.');}
  finally{setBusy(false);}
 }
 async function submitRequest(){
  if(!props.qaSeatRequestsEnabled||busy||!consent||!result||
     result.kind==='unchanged'||result.requestedSeats!==target||
     !Number.isSafeInteger(result.quoteRevision)||result.quoteRevision<1||
     !result.checkoutRequestKey)return;
  const key=props.organizationId+':'+props.quoteId+':'+
   result.quoteRevision+':'+result.currentSeats+':'+result.requestedSeats;
  if(!attempt.current||attempt.current.key!==key)
   attempt.current={key,requestId:crypto.randomUUID(),operationKey:crypto.randomUUID()};
  setBusy(true);setMessage(null);
  const form=new FormData();
  form.set('organization_id',props.organizationId);
  form.set('quote_id',props.quoteId);
  form.set('request_id',attempt.current.requestId);
  form.set('operation_key',attempt.current.operationKey);
  form.set('checkout_request_key',result.checkoutRequestKey);
  form.set('requested_seats',String(result.requestedSeats));
  form.set('confirmation','I_CONFIRM_QA_SEAT_CHANGE_REVIEW_ONLY');
  try{
   const response=await fetch('/api/enterprise-modular/test-seat-request',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409?
     'Ya existe una solicitud en revisión o el período pagado cambió. Consulta el expediente.':
     'No fue posible registrar la solicitud de QA. Reintenta con el mismo folio.');
    return;
   }
   const data=await response.json() as {
    requestId:string;status:string;canApply:boolean;
    createsCharge:boolean;grantsEntitlements:boolean
   };
   if(data.requestId!==attempt.current?.requestId||
      data.status!=='submitted'||data.canApply!==false||
      data.createsCharge!==false||data.grantsEntitlements!==false){
    setMessage('La respuesta de la solicitud no pudo verificarse.');return;
   }
   setSubmitted(data.requestId);setConsent(false);
   setMessage('Solicitud registrada para revisión de Garciloga (QA). No se realizó ningún cobro.');
  }catch{setMessage('Sin confirmación del servidor. Reintenta la misma operación para evitar duplicados.');}
  finally{setBusy(false);}
 }
 return <section className={styles.requestArea} aria-label="Simulación de cambios de licencias TEST">
  <h4>Simular cambio de licencias · Stripe Test</h4>
  <p className={styles.muted}>Disponible únicamente después de una factura de prueba pagada y verificada.
   No modifica el contrato ni realiza cargos.</p>
  <label htmlFor="enterprise-test-seat-count">Número solicitado de licencias</label>
  <input id="enterprise-test-seat-count" className={styles.number} type="number"
   min={5} max={100000} step={1} value={target}
   onChange={e=>setTarget(Number(e.target.value))}/>
  <div className={styles.requestActions}>
   <button type="button" disabled={busy||!Number.isSafeInteger(target)||target<5||target>100000}
    onClick={()=>void check()}>{busy?'Consultando…':'Ver estimación de prueba'}</button>
  </div>
  {message&&<p className={styles.notice} role="status">{message}</p>}
  {result&&<div className={styles.notice} role="status">
    <strong>{result.kind==='increase'?'Aumento de licencias':
     result.kind==='decrease'?'Reducción al final del período':'Sin cambios'}</strong>
    <p>Licencias actuales: {result.currentSeats}. Solicitadas: {result.requestedSeats}.</p>
    <p>{result.kind==='increase'
     ?'Cualquier aumento necesitará pago confirmado, consentimiento y aprobación del propietario.'
     :result.kind==='decrease'
      ?'La reducción se programaría al terminar el período anual pagado.'
      :'No se requiere ninguna modificación.'}</p>
    {result.providerProrationCents!==null&&
     <p>Estimación de Stripe Test, no cobrada: {money(result.providerProrationCents)}</p>}
    {result.kind!=='unchanged'&&<p>
     Esta solicitud sigue pendiente de consentimiento empresarial, aprobación de Dirección
     y conciliación de los contratos existentes.
     {result.requiresVerifiedInvoice?' El aumento además exige nueva factura pagada y verificada.':''}
    </p>}
    <p>Solo simulación. Sin derechos nuevos ni reembolsos automáticos.</p>
   </div>}
  {props.qaSeatRequestsEnabled&&result&&result.kind!=='unchanged'&&
   result.requestedSeats===target&&<div className={styles.requestConsent}>
    <label>
     <input type="checkbox" checked={consent} disabled={busy||submitted!==null}
      onChange={e=>setConsent(e.target.checked)}/>
     Confirmo que deseo solicitar la revisión de este cambio de licencias en QA.
     No estoy autorizando un cargo ni una modificación inmediata del contrato.
    </label>
    <button type="button" disabled={busy||!consent||submitted!==null}
     onClick={()=>void submitRequest()}>
     {submitted?'Solicitud registrada':busy?'Registrando…':'Registrar solicitud para revisión'}
    </button>
    {submitted&&<p>Folio QA: <code>{submitted.slice(0,8)}</code></p>}
   </div>}
 </section>;
}
