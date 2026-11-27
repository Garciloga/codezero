'use client';

import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import styles from './cotizaciones.module.css';
import { Button, TextArea } from "../../../ui";

/**
 * Owner action control for an explicitly enabled QA sandbox. UI state does
 * not authorize anything: server independently verifies owner and quote.
 */
export default function QuoteOwnerDecisionControls({quoteId,revision}:{
 quoteId:string;revision:number;
}){
 const router=useRouter();
 const [confirmed,setConfirmed]=useState(false);
 const [reason,setReason]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<string|null>(null);
 const attempt=useRef<{fingerprint:string;requestKey:string}|null>(null);

 async function decide(decision:'approve'|'reject'){
  if(busy||!confirmed||(decision==='reject'&&reason.trim().length<10))return;
  setBusy(true);setMessage(null);
  const form=new FormData();
  form.set('quote_id',quoteId);
  form.set('expected_revision',String(revision));
  // Reuse the same request key after an ambiguous network error. This
  // permits the database's idempotent replay instead of inventing a new
  // commercial decision for every retry.
  const fingerprint=JSON.stringify([quoteId,revision,decision,decision==='reject'?reason.trim():'']);
  if(attempt.current?.fingerprint!==fingerprint)
   attempt.current={fingerprint,requestKey:crypto.randomUUID()};
  form.set('request_key',attempt.current!.requestKey);
  form.set('decision',decision);
  form.set('confirmation','I_CONFIRM_NO_PAYMENT');
  if(decision==='reject')form.set('reason',reason.trim());
  try{
   const response=await fetch('/api/enterprise-modular/owner-decision',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409?
     'La cotización cambió, expiró o ya fue procesada. Actualiza el expediente.':
     'No se pudo registrar la decisión. No se realizó ningún cargo.');
    return;
   }
   setMessage(decision==='approve'?
    'Aprobación comercial registrada en QA. No se realizaron cobros.':
    'Rechazo comercial registrado en QA. No se realizaron cobros.');
   setConfirmed(false);
   attempt.current=null;
   router.refresh();
  }catch{
   setMessage('No fue posible confirmar la operación. Comprueba el expediente antes de reintentarlo.');
  }finally{setBusy(false);}
 }
 return <div className={styles.decision}>
  <p><strong>Acciones de revisión · Solo QA</strong></p>
  <p className={styles.muted}>La aprobación únicamente valida esta propuesta comercial. No activa licencias ni genera pagos.</p>
  <label className={styles.confirm}>
   <input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>
   <span>Confirmo que revisé la cotización, el importe y el consentimiento del cliente. Esta acción no realiza cobros.</span>
  </label>
  <TextArea label="Motivo de rechazo" className={styles.reason} maxLength={500} placeholder="Indica qué debe corregir la empresa para volver a solicitar una propuesta." value={reason} onChange={e=>setReason(e)} isDisabled={busy} rows={3} />
  <div className={styles.decisionButtons}>
   <Button variant="secondary" onClick={()=>decide('approve')} disabled={busy||!confirmed}>
    {busy?'Procesando…':'Aprobar comercialmente'}
   </Button>
   <Button variant="secondary" onClick={()=>decide('reject')} disabled={busy||!confirmed||reason.trim().length<10}>
    Rechazar con motivo
   </Button>
  </div>
  {message&&<p role="status" className={styles.muted}>{message}</p>}
 </div>;
}
