"use client";
import {useCallback,useEffect,useState} from "react";
import {postJson,explain} from "../api";
import s from "../asistencia.module.css";
type Pending={id:string;employeeName:string;created_at:string;recorded_at_utc:string;
 accuracy_meters:number|null;distance_meters:number|null;reason:string};
export function PresenceReviewInbox({organizationId,canEdit}:{organizationId:string;canEdit:boolean}){
 const [items,setItems]=useState<Pending[]>([]);
 const [message,setMessage]=useState(""),[busy,setBusy]=useState<string|null>(null);
 const [loaded,setLoaded]=useState(false);
 const refresh=useCallback(async()=>{
  try{
   const res=await fetch("/api/v1/presence/review?organizationId="+encodeURIComponent(organizationId),
     {credentials:"same-origin",cache:"no-store"});
   const data=await res.json();
   if(!res.ok){setMessage("No se pudo consultar la bandeja de presencia.");return;}
   setItems(Array.isArray(data.requests)?data.requests:[]);setLoaded(true);
  }catch{setMessage("La bandeja de presencia no está disponible.");}
 },[organizationId]);
 useEffect(()=>{void refresh();},[refresh]);
 async function review(item:Pending,action:"APPROVE_EXCEPTION"|"REJECT_EXCEPTION"){
  const comment=window.prompt(action==="APPROVE_EXCEPTION"?
   "Justificación de la excepción (no equivale a presencia GPS verificada):":
   "Motivo del rechazo de la excepción:")?.trim();
  if(!comment||comment.length<10){setMessage("Escribe un motivo de al menos 10 caracteres.");return;}
  setBusy(item.id);setMessage("");
  const res=await postJson("/api/v1/presence/review",{
   organizationId,checkId:item.id,action,comment
  });
  setBusy(null);
  if(!res.ok){setMessage(res.data?.detail as string||explain(res.code));return;}
  setMessage(action==="APPROVE_EXCEPTION"?
    (res.data as {recalculationPending?:boolean})?.recalculationPending?
      "Excepción aprobada; el recálculo de la tarjeta requiere revisión posterior.":
      "Excepción aprobada. La presencia no se certificó por GPS.":"Excepción rechazada; el fichaje se conserva para revisión laboral.");
  void refresh();
 }
 return <section className={s.panel} aria-label="Inbox Presence Shield">
  <h2>Presence Shield · Entradas provisionales ({loaded?items.length:"…" })</h2>
  <p className={s.muted}>Marcas guardadas sin conexión. Revisa la evidencia antes de aceptar una excepción. No se deben eliminar horas realmente trabajadas.</p>
  {!loaded?<p className={s.muted}>Consultando incidencias…</p>:
   !items.length?<p className={s.empty}>No hay entradas pendientes de revisión de presencia.</p>:
   <ul className={s.list}>{items.map(item=><li key={item.id}>
    <div>
     <p className={s.name}>{item.employeeName}</p>
     <p className={s.muted}>{new Date(item.recorded_at_utc).toLocaleString("es-MX")} · Entrada provisional sin prueba QR en línea</p>
     <p className={s.muted}>GPS capturado: {item.accuracy_meters!=null?
      "precisión "+item.accuracy_meters+" m":"sin precisión verificable"}</p>
    </div>
    {canEdit&&<span className={s.row}>
      <button className={s.btn} type="button" disabled={busy===item.id}
       onClick={()=>void review(item,"APPROVE_EXCEPTION")}>Aprobar excepción</button>
      <button className={s.btnGhost} type="button" disabled={busy===item.id}
       onClick={()=>void review(item,"REJECT_EXCEPTION")}>Rechazar</button>
    </span>}
   </li>)}</ul>}
  {message&&<p role="status" className={s.muted}>{message}</p>}
 </section>;
}
