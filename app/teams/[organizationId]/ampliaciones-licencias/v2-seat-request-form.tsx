'use client';
import LocalizedClient from "../../../components/localization/client";
import {useRef,useState} from 'react';
import styles from '../cotizador-modular/quote.module.css';
import { Button, Checkbox } from "../../../ui";

/** Manager consent form. Sends only scoped IDs; server derives everything else. */
export default function V2SeatRequestForm(props:{organizationId:string;quoteId:string;minimumSeats:number}){
 const [seats,setSeats]=useState(String(props.minimumSeats));
 const [maxMxn,setMaxMxn]=useState('');
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [done,setDone]=useState(false);
 const [message,setMessage]=useState<string|null>(null);
 const ids=useRef<{request:string;operation:string}|null>(null);
 const seatsN=Number(seats),maxCents=Math.round(Number(maxMxn)*100);
 const valid=Number.isSafeInteger(seatsN)&&seatsN>=props.minimumSeats&&seatsN<=100000&&
  Number.isSafeInteger(maxCents)&&maxCents>0&&maxCents<=99999999;
 async function submit(e:React.FormEvent){
  e.preventDefault();
  if(!valid||!consent||busy||done)return;
  // Stable IDs across retries of THIS submission: server replay is idempotent.
  if(!ids.current)ids.current={request:crypto.randomUUID(),operation:crypto.randomUUID()};
  const f=new FormData();
  f.set('organization_id',props.organizationId);f.set('quote_id',props.quoteId);
  f.set('request_id',ids.current.request);f.set('operation_key',ids.current.operation);
  f.set('requested_seats',String(seatsN));f.set('maximum_cents',String(maxCents));
  f.set('confirmation','I_CONFIRM_QA_V2_SEAT_REVIEW_NO_BILLING');
  setBusy(true);setMessage(null);
  try{
   const r=await fetch('/api/enterprise-modular/test-seat-v2-request',{method:'POST',body:f,credentials:'same-origin',cache:'no-store'});
   if(r.status===429){setMessage('Demasiados intentos. Espera unos minutos.');return;}
   if(!r.ok){setMessage(r.status===409?'Tu contrato o el importe estimado cambió. Revisa el máximo autorizado.':'No se registró la solicitud. No se realizó ningún cobro.');return;}
   setDone(true);setMessage('Solicitud enviada. Dirección Garciloga la revisará; no se ha cobrado nada.');
  }catch{setMessage('Resultado de red incierto. Vuelve a enviar: la misma solicitud no se duplica.');}
  finally{setBusy(false);}
 }
 return <LocalizedClient><form className={styles.requestArea} onSubmit={submit} noValidate>
  <label htmlFor="v2seats"><strong>Nuevo total de licencias</strong></label>
  <input id="v2seats" className={styles.number} type="number" inputMode="numeric" min={props.minimumSeats} max={100000}
   value={seats} onChange={e=>setSeats(e.target.value)} disabled={done} aria-describedby="v2seats-help"/>
  <small id="v2seats-help" className={styles.muted}>Mínimo {props.minimumSeats}. Es el total, no las adicionales.</small>
  <label htmlFor="v2max"><strong>Importe máximo que autorizas (MXN)</strong></label>
  <input id="v2max" className={styles.number} type="number" inputMode="decimal" min={1} step="0.01"
   value={maxMxn} onChange={e=>setMaxMxn(e.target.value)} disabled={done} aria-describedby="v2max-help"/>
  <small id="v2max-help" className={styles.muted}>Stripe calcula la prorrata real; si supera este máximo, la solicitud se rechaza sin cobro.</small>
  <div className={styles.requestConsent}>
   <Checkbox isSelected={consent} onChange={setConsent} isDisabled={done}>
    <span>Como administrador de la empresa, autorizo solicitar esta ampliación por el importe máximo indicado y entiendo que requiere aprobación de Dirección Garciloga y un pago verificado antes de aplicarse.</span></Checkbox>
   <Button variant="secondary" type="submit" disabled={!valid||!consent||busy||done}>{busy?'Enviando…':done?'Enviada':'Enviar solicitud'}</Button>
  </div>
  {message&&<p className={styles.notice} role="status" aria-live="polite">{message}</p>}
 </form></LocalizedClient>;
}
