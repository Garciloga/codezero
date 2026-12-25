"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
import { Button } from "../../ui";

type StaleApproval={
 requestId:string;stepId:string;employeeId:string;employeeName:string;
 fromActorId:string|null;currentManagerId:string|null;canReassign:boolean
};
async function call<T>(url:string,body?:object):Promise<T>{
 const response=await fetch(url,{
  method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,
  body:body?JSON.stringify(body):undefined
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(String(data.detail??data.error??"No se completó la operación"));
 return data as T;
}
/**
 * Administrative repair for a pending manager approval after reports_to changes.
 * The true target is computed by the database; the browser cannot choose a user.
 */
export function LeaveManagerReassignment({organizationId}:{organizationId:string}){
  const {t: translated} = useLanguage();
 const [items,setItems]=useState<StaleApproval[]>([]);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  const qs="?organizationId="+encodeURIComponent(organizationId);
  const data=await call<{items:StaleApproval[]}>("/api/v1/leave/approvals/reassign"+qs);
  setItems(data.items);
 },[organizationId]);
 useEffect(()=>{void refresh().catch(e=>setNotice((e as Error).message));},[refresh]);
 async function reassign(item:StaleApproval){
  if(!item.canReassign)return;
  const reason=window.prompt(translated("Explica el cambio de responsable (mínimo 10 caracteres):"));
  if(!reason||reason.trim().length<10)return;
  setBusy(true);setNotice("");
  try{
   const response=await call<{reassignment:{toActorId:string;replayed:boolean}}>(
    "/api/v1/leave/approvals/reassign",{
     organizationId,requestId:item.requestId,
     reason:reason.trim(),idempotencyKey:crypto.randomUUID()
    });
   setNotice("Solicitud reasignada al responsable vigente ("
    +response.reassignment.toActorId.slice(0,8)
    +"). No se concedió ninguna aprobación ni se modificó el saldo.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 return <LocalizedClient><section id="leave-reassignment" className={s.preview} aria-label="Reasignación de aprobaciones pendientes">
  <p className={s.eyebrow}>RESPONSABLES · CONTINUIDAD DE SOLICITUDES</p>
  <h2>Cambios de supervisor pendientes</h2>
  <p className={s.muted}>Detecta ausencias detenidas porque cambió el responsable del empleado. RR. HH. puede reenviarlas al jefe vigente en el organigrama sin sustituir ni borrar el historial. El nuevo supervisor deberá aprobar o rechazar normalmente.</p>
  <div className={s.requestList}>
   {items.length===0?<p className={s.muted}>No hay solicitudes pendientes de reasignación.</p>:
    items.map(item=><article key={item.stepId} className={s.request}>
     <div>
      <strong>{item.employeeName}</strong>
      <p>Solicitud {item.requestId.slice(0,8)} · Responsable anterior:
       {item.fromActorId?item.fromActorId.slice(0,8):"Sin asignación"}</p>
      <p>{item.currentManagerId
       ?"Nuevo responsable: "+item.currentManagerId.slice(0,8)
       :"Sin jefe directo asignado en el organigrama"}</p>
      {!item.canReassign&&<p className={s.muted}>
       Corrige primero el responsable del empleado en el organigrama. No se permite asignación arbitraria.
      </p>}
     </div>
     {item.canReassign&&<Button variant="secondary" onClick={()=>void reassign(item)} disabled={busy}>
      Reasignar con auditoría
     </Button>}
    </article>)
   }
  </div>
  {notice&&<p className={s.notice} role="status">{notice}</p>}
 </section></LocalizedClient>;
}
