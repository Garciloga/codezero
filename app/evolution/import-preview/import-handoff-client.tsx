'use client';

import {useRef,useState} from 'react';
import styles from './import-preview.module.css';
import ImportActivationPreviewClient from './import-activation-preview-client';

type HandoffStatus='not_prepared'|'pending_review'|'approved_for_future_activation'|'rejected'|'voided';
type Review={
 batchId:string;status:HandoffStatus;revision:number;rowCount:number;
 reviewValid:boolean;activationEnabled:false;invited:0;assigned:0;
};
const valid=new Set<HandoffStatus>([
 'not_prepared','pending_review','approved_for_future_activation','rejected','voided'
]);
const labels:Record<HandoffStatus,string>={
 not_prepared:'Sin revisión de incorporación',
 pending_review:'Pendiente de segunda aprobación',
 approved_for_future_activation:'Plan autorizado, activación bloqueada',
 rejected:'Plan de incorporación rechazado',
 voided:'Autorización anulada',
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safe(value:unknown):Review|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const r=value as Record<string,unknown>;
 if(!uuid.test(String(r.batchId))||!valid.has(r.status as HandoffStatus)||
  typeof r.revision!=='number'||!Number.isSafeInteger(r.revision)||
  r.revision<0||r.revision>3||
  typeof r.rowCount!=='number'||!Number.isSafeInteger(r.rowCount)||
  r.rowCount<0||r.rowCount>100||
  typeof r.reviewValid!=='boolean'||r.activationEnabled!==false||
  r.invited!==0||r.assigned!==0)return null;
 return {batchId:String(r.batchId),status:r.status as HandoffStatus,
  revision:r.revision,rowCount:r.rowCount,reviewValid:r.reviewValid,
  activationEnabled:false,invited:0,assigned:0};
}

export default function ImportHandoffClient({organizationId,batchId,allowActivationPreview}:{
 organizationId:string;batchId:string;allowActivationPreview:boolean;
}){
 const actionIds=useRef<Record<string,string>>({});
 const [review,setReview]=useState<Review|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const actionId=(kind:string,revision:number)=>{
  const key=kind+':'+revision;
  return actionIds.current[key]??(actionIds.current[key]=crypto.randomUUID());
 };
 async function load(){
  const response=await fetch('/api/evolution/import-handoff?'+
   new URLSearchParams({organization_id:organizationId,batch_id:batchId}),{
   credentials:'same-origin',cache:'no-store',
  });
  const raw:unknown=await response.json().catch(()=>null);
  const record=safe(raw);
  if(!response.ok||!record||record.batchId!==batchId)
   throw Error('La revisión de incorporación no está disponible.');
  setReview(record);
  return record;
 }
 async function submit(input:Record<string,unknown>){
  const response=await fetch('/api/evolution/import-handoff',{
   method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({organizationId,batchId,...input}),
  });
  if(!response.ok)
   throw Error(response.status===409?
    'El lote o la aprobación cambió. Consulta de nuevo el estado.':
    'La operación de revisión no está disponible.');
  await load(); // read authoritative freshness after every transition
 }
 async function run(fn:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setError('');setMessage('');
  try{await fn()}catch(e){setError(e instanceof Error?e.message:'Error de revisión.')}
  finally{setBusy(false)}
 }
 function prepare(){void run(async()=>{
  if(!confirm('¿Crear una segunda revisión de incorporación? Esto no activa usuarios.'))return;
  await submit({action:'prepare',actionId:actionId('prepare',0)});
  setMessage('Preparada la segunda revisión. Ninguna cuenta ha sido activada.');
 })}
 function decide(decision:'approve'|'reject'|'void'){void run(async()=>{
  if(!review||!review.reviewValid)return;
  const expectedRevision=decision==='void'?2:1;
  if(review.revision!==expectedRevision)return;
  if(!confirm(decision==='approve'?
    '¿Autorizar el plan para una posible activación futura? No enviará invitaciones ni asignará cursos.':
    decision==='reject'?'¿Rechazar el plan de incorporación?':
    '¿Anular la autorización del plan de incorporación?'))return;
  await submit({action:'decide',decision,expectedRevision,
   actionId:actionId(decision,expectedRevision)});
  setMessage('Decisión de incorporación registrada; activación e invitaciones siguen bloqueadas.');
 })}
 return <section className={styles.report} aria-label="Segunda aprobación de incorporación">
  <div className={styles.reportHeader}>
   <h3>Incorporación · segunda autorización</h3>
   <span className={styles.state}>Sin altas automáticas</span>
  </div>
  <p className={styles.help}>
   Esta aprobación es distinta de la aprobación del CSV. Revisa el lote y las
   posiciones vinculadas antes de autorizar su posible incorporación futura.
   Aunque se apruebe, no se envían invitaciones, no se activan cuentas y no se
   asignan cursos ni certificados.
  </p>
  <div className={styles.actions}>
   <button type="button" disabled={busy} className={styles.secondary}
    onClick={()=>void run(async()=>{await load();setMessage('Revisión actualizada.');})}>
    Consultar segunda revisión
   </button>
   {review?.status==='not_prepared'&&
    <button type="button" disabled={busy}
     className={styles.primary} onClick={prepare}>Preparar revisión</button>}
   {review?.status==='pending_review'&&review.reviewValid&&<>
    <button type="button" disabled={busy} className={styles.primary}
     onClick={()=>decide('approve')}>Autorizar plan futuro</button>
    <button type="button" disabled={busy} className={styles.secondary}
     onClick={()=>decide('reject')}>Rechazar plan</button>
   </>}
   {review?.status==='approved_for_future_activation'&&review.reviewValid&&
    <button type="button" disabled={busy} className={styles.secondary}
     onClick={()=>decide('void')}>Anular autorización</button>}
  </div>
  {review&&<div className={styles.batchMeta}>
   <div><span>Estado de incorporación</span><strong>{labels[review.status]}</strong></div>
   <div><span>Revisión</span><strong>{review.revision}</strong></div>
   <div><span>Registros considerados</span><strong>{review.rowCount}</strong></div>
   <div><span>Datos de staging vigentes</span>
    <strong>{review.reviewValid?'Sí':'No, actualización requerida'}</strong></div>
  </div>}
  {review&&!review.reviewValid&&review.status!=='not_prepared'&&
   <p role="alert" className={styles.error}>
    El staging original cambió o ya no está disponible. La aprobación previa
    no puede usarse para activar colaboradores.
   </p>}
  {allowActivationPreview&&review?.status==='approved_for_future_activation'&&
    review.reviewValid&&<ImportActivationPreviewClient
      organizationId={organizationId} batchId={batchId}/>}
  {message&&<p role="status" className={styles.notice}>{message}</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  <p className={styles.disclaimer}>
   Activaciones: 0 · Invitaciones: 0 · Asignaciones profesionales efectivas: 0.
   La activación real requiere un proceso independiente todavía no habilitado.
  </p>
 </section>;
}
