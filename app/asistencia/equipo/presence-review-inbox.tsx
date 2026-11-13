"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import s from "../asistencia.module.css";
type Item={id:string;employee_id:string;employeeName:string;recorded_at_utc:string;reason:string;
 radius_meters:number;distance_meters:number|null;accuracy_meters:number|null;self:boolean};
export function PresenceReviewInbox({organizationId,canEdit}:{organizationId:string;canEdit:boolean}){
 const [items,setItems]=useState<Item[]>([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState("");
 const [pending,setPending]=useState(()=>new Set<string>()),[notes,setNotes]=useState<Record<string,string>>({});
 const deciding=useRef(new Set<string>());
 const refresh=useCallback(async()=>{
  try{
   const r=await fetch("/api/v1/presence/review?organizationId="+encodeURIComponent(organizationId),
    {credentials:"same-origin",cache:"no-store"});
   const j=await r.json();if(!r.ok)throw new Error(j.error??"No disponible");
   setItems(j.items??[]);setError("");
  }catch(e){setError(String(e instanceof Error?e.message:e));}
  finally{setLoading(false);}
 },[organizationId]);
 useEffect(()=>{void refresh();},[refresh]);
 async function decide(item:Item,decision:"CONFIRMED"|"DISPUTED"){
  if(!canEdit||item.self||deciding.current.has(item.id))return;
  const reason=notes[item.id]??"";
  if(decision==="DISPUTED"&&reason.trim().length<5){
   setError("Escribe un motivo de al menos cinco caracteres para disputar la marcación.");return;
  }
  deciding.current.add(item.id);setPending(previous=>new Set(previous).add(item.id));
  try{
   const r=await fetch("/api/v1/presence/review",{method:"POST",credentials:"same-origin",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({organizationId,id:item.id,decision,reason})});
   const j=await r.json();
   if(!r.ok)throw new Error(j.error??"No se pudo registrar la decisión");
   setError("");await refresh();
  }catch(e){setError(String(e instanceof Error?e.message:e));}
  finally{
   deciding.current.delete(item.id);
   setPending(previous=>{const next=new Set(previous);next.delete(item.id);return next;});
  }
 }
 return <section id="presence-reviews" className={s.panel}>
  <h2>Inbox · Presence Shield ({loading?"…":items.length})</h2>
  <p className={s.muted}>Entradas registradas sin conexión y pendientes de revisión. Confirmarlas no significa que GPS + QR hayan verificado la presencia ni modifica las horas trabajadas.</p>
  {error&&<p role="alert" className={s.bad}>{error}</p>}
  {!loading&&items.length===0&&<p className={s.empty}>No hay entradas provisionales por revisar.</p>}
  <ul className={s.list}>{items.map(item=><li key={item.id}>
   <div style={{flex:1,minWidth:0}}>
    <p className={s.name}>{item.employeeName} · {new Date(item.recorded_at_utc).toLocaleString("es-MX")}</p>
    <p className={s.muted}>Registro provisional · {item.reason} · Radio configurado: {item.radius_meters} m
      {item.distance_meters!=null?` · Distancia informada: ${item.distance_meters} m`:""}</p>
    {canEdit&&!item.self&&<div className={s.form} style={{marginTop:8}}>
     <input className={s.input} aria-label="Motivo de revisión" maxLength={1500}
       placeholder="Motivo (obligatorio si se disputa)"
       value={notes[item.id]??""} onChange={e=>setNotes(p=>({...p,[item.id]:e.target.value}))}/>
     <div className={s.row}>
      <button className={s.btn} type="button" disabled={pending.has(item.id)}
       onClick={()=>void decide(item,"CONFIRMED")}>Confirmar revisión</button>
      <button className={s.btnGhost} type="button" disabled={pending.has(item.id)}
       onClick={()=>void decide(item,"DISPUTED")}>Disputar entrada</button>
     </div>
    </div>}
    {item.self&&<p className={s.muted}>Otro responsable debe revisar tu propia entrada.</p>}
   </div>
  </li>)}</ul>
 </section>;
}
