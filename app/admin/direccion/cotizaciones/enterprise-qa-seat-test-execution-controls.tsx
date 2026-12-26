'use client';
import {useRef,useState} from 'react';
import styles from './cotizaciones.module.css';

/**
 * Opt-in TEST subscription mutation. This is NOT the commercial review
 * button. It must never be displayed unless server QA execution flags
 * and the customer + founder review state are both verified.
 */
export default function EnterpriseQaSeatTestExecutionControls(props:{
 requestId:string;organizationId:string;quoteId:string;
 fromSeats:number;toSeats:number;estimateCents:number;
}){
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<string|null>(null);
 const [submitted,setSubmitted]=useState(false);
 const key=useRef<string|null>(null);
 async function execute(){
  if(!consent||busy||submitted)return;
  if(!key.current)key.current=crypto.randomUUID();
  const form=new FormData();
  form.set('request_id',props.requestId);
  form.set('organization_id',props.organizationId);
  form.set('quote_id',props.quoteId);
  form.set('operation_key',key.current);
  form.set('confirmation','I_AUTHORIZE_ONE_STRIPE_TEST_SEAT_INCREASE');
  setBusy(true);setMessage(null);
  try{
   const response=await fetch('/api/enterprise-modular/test-seat-execute',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409?
     'Cambió el precio, suscripción o autorización. No vuelvas a intentar sin conciliar el expediente.':
     'No se confirmó el estado en Stripe Test. Requiere conciliación manual; no repitas la operación con otra clave.');
    return;
   }
   const result=await response.json() as {
    requestId:string;providerAttempted:boolean;replayed:boolean;
    requiresSignedPaymentEvidence:boolean;
    canGrantLiveEntitlements:boolean;liveCharge:boolean;
   };
   if(result.requestId!==props.requestId||
      result.requiresSignedPaymentEvidence!==true||
      result.canGrantLiveEntitlements!==false||result.liveCharge!==false){
    setMessage('Respuesta inesperada. Verifica el expediente antes de cualquier nueva acción.');
    return;
   }
   setSubmitted(true);
   setMessage(result.replayed?
    'Ya existía una reserva. No se repitió la actualización de Stripe Test. Verifica el comprobante firmado.':
    'Se envió una única actualización a Stripe Test. Falta el webhook de factura pagada. No se activó ninguna licencia real.');
  }catch{
   setMessage('Resultado de red incierto. No generes otra clave; concilia primero Stripe Test y el registro.');
  }finally{setBusy(false);}
 }
 const amount=new Intl.NumberFormat('es-MX',{
  style:'currency',currency:'MXN'
 }).format(props.estimateCents/100);
 return <div className={styles.decision}>
  <strong>Laboratorio QA · Ejecutar aumento en Stripe TEST</strong>
  <p className={styles.muted}>
   De {props.fromSeats} a {props.toSeats} licencias. Importe de referencia TEST: {amount}.
   El servidor exige que una nueva vista previa de Stripe coincida exactamente;
   si cambia, bloquea el intento.
  </p>
  <label className={styles.confirm}>
   <input type="checkbox" checked={consent}
    onChange={e=>setConsent(e.currentTarget.checked)}
    disabled={busy||submitted}/>
   Confirmo personalmente una actualización exclusiva en Stripe Test, que
   puede generar una factura de prueba. Entiendo que esta acción es distinta
   de aprobar la revisión comercial y que no activa licencias reales.
  </label>
  <div className={styles.decisionButtons}>
   <button type="button" onClick={()=>void execute()}
    disabled={!consent||busy||submitted}>
    {busy?'Verificando…':'Ejecutar una vez en Stripe Test'}
   </button>
  </div>
  {message&&<p className={styles.muted} role="status">{message}</p>}
 </div>;
}
