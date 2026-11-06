'use client';
import {useState} from 'react';
import styles from './quote.module.css';

type Estimate={
 kind:'increase'|'decrease'|'unchanged';
 effectiveAt:string;currentSeats:number;requestedSeats:number;
 providerProrationCents:number|null;currency:'mxn';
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
}){
 const [target,setTarget]=useState(props.originalSeats+1);
 const [busy,setBusy]=useState(false);
 const [result,setResult]=useState<Estimate|null>(null);
 const [message,setMessage]=useState<string|null>(null);
 async function check(){
  if(busy||!Number.isSafeInteger(target)||target<5||target>100000)return;
  setBusy(true);setMessage(null);setResult(null);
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
 </section>;
}
