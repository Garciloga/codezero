'use client';
import {useRef,useState} from 'react';
import styles from './cotizaciones.module.css';
import { Button, Checkbox } from "../../../ui";

/**
 * Two SEPARATE founder actions:
 *  1. Commercial QA review (approve/reject) — never charges.
 *  2. Explicit Stripe TEST execution — one idempotent test invoice.
 * Real (Live) charging is not available from this screen.
 */
export function V2SeatReviewControls(props:{requestId:string;organizationId:string;quoteId:string}){
 const [reason,setReason]=useState('');
 const [confirm,setConfirm]=useState(false);
 const [busy,setBusy]=useState(false);
 const [done,setDone]=useState<string|null>(null);
 const [msg,setMsg]=useState<string|null>(null);
 const key=useRef<string|null>(null);
 async function send(decision:'approve_for_qa_review'|'reject'){
  if(!confirm||busy||done)return;
  if(decision==='reject'&&(reason.trim().length<10||reason.trim().length>500)){
   setMsg('El motivo de rechazo debe tener entre 10 y 500 caracteres.');return;}
  if(!key.current)key.current=crypto.randomUUID();
  const f=new FormData();
  f.set('request_id',props.requestId);f.set('organization_id',props.organizationId);
  f.set('quote_id',props.quoteId);f.set('operation_key',key.current);
  f.set('decision',decision);if(decision==='reject')f.set('reason',reason.trim());
  f.set('confirmation','I_CONFIRM_QA_V2_OWNER_REVIEW_NO_BILLING');
  setBusy(true);setMsg(null);
  try{
   const r=await fetch('/api/enterprise-modular/owner-seat-v2-review',{method:'POST',body:f,credentials:'same-origin',cache:'no-store'});
   if(!r.ok){setMsg(r.status===403?'No autorizado: el solicitante no puede aprobar su propia solicitud.':'No se registró la decisión.');return;}
   setDone(decision);setMsg(decision==='reject'?'Rechazo registrado.':'Aprobación comercial registrada. No se cobró nada.');
  }catch{setMsg('Resultado de red incierto. Reintenta: la misma clave evita duplicados.');}
  finally{setBusy(false);}
 }
 return <div className={styles.panel}>
  <h4>1 · Aprobación comercial (sin cobro)</h4>
  <Checkbox isSelected={confirm} onChange={e=>setConfirm(e)} isDisabled={!!done}>Revisé cantidad anterior y nueva, máximo autorizado, vigencia y comprobante previo.</Checkbox>
  <textarea aria-label="Motivo de rechazo" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={2} placeholder="Motivo (solo para rechazar)" disabled={!!done}/>
  <div><Button variant="secondary" onClick={()=>send('approve_for_qa_review')} disabled={!confirm||busy||!!done}>Aprobar para QA</Button>{' '}
   <Button variant="secondary" onClick={()=>send('reject')} disabled={!confirm||busy||!!done}>Rechazar</Button></div>
  {msg&&<p role="status" aria-live="polite">{msg}</p>}
 </div>;
}

export function V2SeatTestExecutionControls(props:{requestId:string;organizationId:string;quoteId:string;
 fromSeats:number;toSeats:number;maximumCents:number}){
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [sent,setSent]=useState(false);
 const [msg,setMsg]=useState<string|null>(null);
 const key=useRef<string|null>(null);
 async function run(){
  if(!consent||busy||sent)return;
  if(!key.current)key.current=crypto.randomUUID();
  const f=new FormData();
  f.set('request_id',props.requestId);f.set('organization_id',props.organizationId);
  f.set('quote_id',props.quoteId);f.set('operation_key',key.current);
  f.set('confirmation','I_AUTHORIZE_ONE_STRIPE_TEST_V2_SEAT_INCREASE');
  setBusy(true);setMsg(null);
  try{
   const r=await fetch('/api/enterprise-modular/test-seat-v2-execute',{method:'POST',body:f,credentials:'same-origin',cache:'no-store'});
   if(!r.ok){setMsg(r.status===409?'Cambió precio, suscripción o autorización. Concilia antes de cualquier acción.':
    'Estado incierto en Stripe Test. Requiere conciliación manual; no repitas con otra clave.');return;}
   const j=await r.json() as {requestId:string;replayed:boolean;grantsEntitlements:boolean;liveCharge:boolean};
   if(j.requestId!==props.requestId||j.grantsEntitlements!==false||j.liveCharge!==false){setMsg('Respuesta inesperada. Verifica el expediente.');return;}
   setSent(true);setMsg(j.replayed?'Ya existía una reserva; no se repitió la operación en Stripe Test.':
    'Se envió una única actualización a Stripe Test. Las licencias se registran solo con el webhook firmado de factura pagada.');
  }catch{setMsg('Resultado de red incierto. No generes otra clave; concilia primero.');}
  finally{setBusy(false);}
 }
 const amount=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(props.maximumCents/100);
 return <div className={styles.panel}>
  <h4>2 · Autorización de prueba Stripe TEST</h4>
  <p>{props.fromSeats} → {props.toSeats} licencias · máximo {amount}. Genera una factura de prueba; nunca un cobro real.</p>
  <Checkbox isSelected={consent} onChange={e=>setConsent(e)} isDisabled={sent}>Autorizo expresamente una sola operación en Stripe Test.</Checkbox>
  <Button variant="secondary" onClick={run} disabled={!consent||busy||sent}>{busy?'Ejecutando…':'Ejecutar en Stripe Test'}</Button>
  {msg&&<p role="status" aria-live="polite">{msg}</p>}
 </div>;
}
