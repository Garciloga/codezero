"use client";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";

type DocumentItem={draftId:string;employeeNumber:string;classificationCode:string;
 leaveCategory:string;jurisdiction:string;presenceEvidenceMinutes:number;
 approvedLeaveEvidenceMinutes:number};
type Transfer={state:string;attestationId?:string;sha256?:string;
 document?:{schemaVersion:string;items:DocumentItem[]}|null;
 payrollAuthorized:false;exportAuthorized:false;transferExecuted:false};

export function LeavePayrollTransfer({organizationId,packetId,canAttest}:{
 organizationId:string;packetId:string;canAttest:boolean}){
 const [transfer,setTransfer]=useState<Transfer|null>(null);
 const [busy,setBusy]=useState(false);
 const [reason,setReason]=useState("");
 const [message,setMessage]=useState("");
 const load=useCallback(async()=>{
  if(!canAttest)return;
  const u="/api/v1/leave/payroll/packets/"+packetId+"/transfer?organizationId="+
   encodeURIComponent(organizationId);
  const r=await fetch(u,{credentials:"same-origin",cache:"no-store"});
  const response=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(String(response.detail??response.error??"Acceso no autorizado"));
  setTransfer(response.transfer as Transfer);
 },[organizationId,packetId,canAttest]);
 useEffect(()=>{void load().catch(e=>setMessage((e as Error).message));},[load]);
 async function attest(){
  if(reason.trim().length<12)return;
  setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/v1/leave/payroll/packets/"+packetId+"/transfer/attest",{
    method:"POST",credentials:"same-origin",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({organizationId,reason:reason.trim(),
      idempotencyKey:crypto.randomUUID()})
   });
   const response=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(String(response.detail??response.error??"La constancia fue rechazada"));
   await load();
   setMessage("Constancia de integridad documental registrada. No se exportó información ni se autorizó ningún pago.");
   setReason("");
  }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 return <div className={s.preview}>
  <h3>Constancia final del propietario</h3>
  <p className={s.muted}>La clasificación exige una última comprobación independiente de la persona propietaria de esta empresa. Esta constancia NO habilita exportaciones, percepciones, deducciones ni pagos.</p>
  {!canAttest?<p className={s.muted}>Sólo la cuenta propietaria de la empresa puede registrar y consultar esta constancia.</p>:
   <>
    {transfer?.state==="NOT_ATTESTED"&&<div className={s.form}>
     <label>Motivo de conformidad documental
      <textarea rows={3} maxLength={2000} value={reason}
       onChange={e=>setReason(e.target.value)}
       placeholder="He revisado el origen, las categorías y la jurisdicción..."/>
     </label>
     <button type="button" className={s.primary}
      disabled={busy||reason.trim().length<12} onClick={()=>void attest()}>
      Registrar constancia documental (no pagar)
     </button>
    </div>}
    {transfer?.state==="READY_FOR_PROVIDER_CONFIGURATION"&&<>
     <p className={s.notice}>Integridad verificada. Pendiente de seleccionar y configurar proveedor de nómina.</p>
     <p className={s.muted}>Huella SHA-256: {transfer.sha256}</p>
     <div className={s.requestList}>
      {(transfer.document?.items??[]).map(item=><article className={s.request} key={item.draftId}>
       <div><strong>Empleado {item.employeeNumber} · {item.classificationCode}</strong>
        <p>{item.leaveCategory} · {item.jurisdiction}</p>
        <p>Presencia documentada: {item.presenceEvidenceMinutes} min ·
         Ausencia documentada: {item.approvedLeaveEvidenceMinutes} min</p>
       </div>
      </article>)}
     </div>
    </>}
    {transfer?.state==="STALE_OR_UNVERIFIED"&&
     <p className={s.notice}>El origen cambió desde la constancia. Debe generarse otro paquete y repetirse la revisión; esta versión no puede enviarse.</p>}
   </>}
  {message&&<p className={s.notice} role="status">{message}</p>}
 </div>;
}
