'use client';
import {useRef,useState} from 'react';
import styles from './cotizaciones.module.css';

export default function EnterpriseQaSeatOwnerReviewControls(props:{
 requestId:string;organizationId:string;quoteId:string;
 oldSeats:number;requestedSeats:number;estimateCents:number|null;
}){
 const [busy,setBusy]=useState(false);
 const [reason,setReason]=useState('');
 const [message,setMessage]=useState<string|null>(null);
 const [outcome,setOutcome]=useState<'approved_for_qa_review'|'rejected'|null>(null);
 const attempt=useRef<{kind:string;operationKey:string}|null>(null);
 async function decide(kind:'approve_for_qa_review'|'reject'){
  if(busy||outcome||kind==='reject'&&(reason.trim().length<10||reason.trim().length>500))
   return;
  if(!attempt.current||attempt.current.kind!==kind)
   attempt.current={kind,operationKey:crypto.randomUUID()};
  const form=new FormData();
  form.set('request_id',props.requestId);
  form.set('organization_id',props.organizationId);
  form.set('quote_id',props.quoteId);
  form.set('operation_key',attempt.current.operationKey);
  form.set('decision',kind);
  form.set('confirmation','I_CONFIRM_QA_REVIEW_NOT_BILLING');
  if(kind==='reject')form.set('reason',reason.trim());
  setBusy(true);setMessage(null);
  try{
   const response=await fetch('/api/enterprise-modular/owner-seat-review',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409?
     'La solicitud ya cambió o su revisión venció. Actualiza el expediente.':
     'No se pudo confirmar la decisión. Puedes reintentar sin duplicarla.');
    return;
   }
   const data=await response.json() as {
    requestId:string;status:string;canApply:boolean;
    createsCharge:boolean;grantsEntitlements:boolean
   };
   const expected=kind==='reject'?'rejected':'approved_for_qa_review';
   if(data.requestId!==props.requestId||data.status!==expected||
      data.canApply!==false||data.createsCharge!==false||
      data.grantsEntitlements!==false){
    setMessage('La respuesta no acreditó una decisión válida.');
    return;
   }
   setOutcome(expected);
   setMessage(kind==='reject'?'Rechazo de QA registrado.':
    'Aprobación de revisión QA registrada. No se realiza ningún cambio de licencias.');
  }catch{setMessage('No hubo confirmación; vuelve a intentar la misma decisión.');}
  finally{setBusy(false);}
 }
 return <div className={styles.decision}>
  <p>{props.oldSeats} licencias actuales → {props.requestedSeats} solicitadas.</p>
  <p className={styles.muted}>
   {props.estimateCents===null?'Reducción propuesta al vencimiento anual.':
    'Estimación Stripe Test: '+new Intl.NumberFormat('es-MX',
     {style:'currency',currency:'MXN'}).format(props.estimateCents/100)}
   {' '}Esta revisión no autoriza cargos ni cambios de contrato.
  </p>
  {!outcome&&<>
   <label className={styles.reason} htmlFor={'qa-seat-reason-'+props.requestId}>
    Motivo en caso de rechazo
    <textarea id={'qa-seat-reason-'+props.requestId} value={reason} maxLength={500}
     onChange={e=>setReason(e.target.value)}
     placeholder="Explica el rechazo (mínimo diez caracteres)"/>
   </label>
   <div className={styles.decisionButtons}>
    <button type="button" disabled={busy}
     onClick={()=>void decide('approve_for_qa_review')}>
     {busy?'Procesando…':'Aprobar solo para revisión QA'}
    </button>
    <button type="button"
     disabled={busy||reason.trim().length<10||reason.trim().length>500}
     onClick={()=>void decide('reject')}>Rechazar</button>
   </div>
  </>}
  {message&&<p role="status" className={styles.muted}>{message}</p>}
 </div>;
}
