"use client";
import {useCallback,useEffect,useState} from "react";
import s from "../asistencia.module.css";
import { useLanguage } from "../../components/localization/provider";
import { teamAttendanceText } from "../../../lib/horizonte/team-attendance";
import { clockTimeLocale } from "../../../lib/horizonte/clock-panel";
import { Button, TextField } from "../../ui";
/** Motivo técnico de la evidencia y errores de la revisión, en palabras. */
const REASON:Record<string,string>={
 OFFLINE_PROVISIONAL_REVIEW:"Registrada sin conexión",MOCK_LOCATION_PROVISIONAL_REVIEW:"Ubicación simulada",
 PRESENCE_GPS_REQUIRED:"Falta la ubicación",PRESENCE_GPS_INACCURATE:"Ubicación poco precisa",
 PRESENCE_OFFICE_LOCATION_MISSING:"Sucursal sin punto GPS autorizado",PRESENCE_OUTSIDE_RADIUS:"Fuera del radio permitido",
 PRESENCE_QR_EXPIRED:"QR vencido",PRESENCE_QR_REPLAYED:"QR ya utilizado",PRESENCE_QR_REQUIRED:"Falta el código QR",
 PRESENCE_UNVERIFIED:"Presencia sin verificar"
};
const REVIEW_ERROR:Record<string,string>={
 PRESENCE_ALREADY_REVIEWED:"Otra persona ya revisó esta entrada. Actualiza la página.",
 PRESENCE_SELF_REVIEW_FORBIDDEN:"Otro responsable debe revisar tu propia entrada.",
 FORBIDDEN:"No tienes permiso para esta acción."
};
type Item={id:string;employee_id:string;employeeName:string;recorded_at_utc:string;reason:string;
 radius_meters:number;distance_meters:number|null;accuracy_meters:number|null;self:boolean};
export function PresenceReviewInbox({organizationId,canEdit}:{organizationId:string;canEdit:boolean}){
 const {locale}=useLanguage(),t=teamAttendanceText(locale);
 const reasonText=(code:string)=>code.startsWith("EXIT_")&&REASON[code.slice(5)]?t("Salida")+" · "+t(REASON[code.slice(5)]):t(REASON[code]??code);
 const [items,setItems]=useState<Item[]>([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState("");
 const [pending,setPending]=useState<string|null>(null),[notes,setNotes]=useState<Record<string,string>>({});
 const refresh=useCallback(async()=>{
  try{
   const r=await fetch("/api/v1/presence/review?organizationId="+encodeURIComponent(organizationId),
    {credentials:"same-origin",cache:"no-store"});
   if(!r.ok)throw new Error();const j=await r.json();
   setItems(j.items??[]);setError("");
  }catch{setError(t("No fue posible cargar las entradas por revisar."));}
  finally{setLoading(false);}
 },[organizationId,t]);
 useEffect(()=>{void refresh();},[refresh]);
 async function decide(item:Item,decision:"CONFIRMED"|"DISPUTED"){
  const reason=notes[item.id]??"";
  if(decision==="DISPUTED"&&reason.trim().length<5){
   setError(t("Escribe un motivo de al menos cinco caracteres para disputar la marcación."));return;
  }
  setPending(item.id);
  try{
   const r=await fetch("/api/v1/presence/review",{method:"POST",credentials:"same-origin",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({organizationId,id:item.id,decision,reason})});
   const j=await r.json().catch(()=>({}));
   if(!r.ok){setError(t(REVIEW_ERROR[j.error]??t("No se pudo registrar la decisión.")));return;}
   setError("");await refresh();
  }catch{setError(t("No se pudo registrar la decisión."));}
  finally{setPending(null);}
 }
 return <section id="presence-reviews" className={s.panel}>
  <h2>Inbox · Presence Shield ({loading?"…":items.length})</h2>
  <p className={s.muted}>{t("Entradas registradas sin conexión y pendientes de revisión. Confirmarlas no significa que GPS + QR hayan verificado la presencia ni modifica las horas trabajadas.")}</p>
  {error&&<p role="alert" className={s.bad}>{error}</p>}
  {!loading&&items.length===0&&<p className={s.empty}>{t("No hay entradas provisionales por revisar.")}</p>}
  <ul className={s.list}>{items.map(item=><li key={item.id}>
   <div style={{flex:1,minWidth:0}}>
    <p className={s.name}>{item.employeeName} · {new Date(item.recorded_at_utc).toLocaleString(clockTimeLocale(locale))}</p>
    <p className={s.muted}>{t("Registro provisional")} · {reasonText(item.reason)} · {t("Radio configurado: {x} m", { x: item.radius_meters })}
      {item.distance_meters!=null?" · "+t("Distancia informada: {x} m", { x: item.distance_meters }):""}</p>
    {canEdit&&!item.self&&<div className={s.form} style={{marginTop:8}}>
     <TextField label={t("Motivo de revisión")} labelHidden maxLength={1500}
       placeholder={t("Motivo (obligatorio si se disputa)")}
       value={notes[item.id]??""} onChange={value=>setNotes(p=>({...p,[item.id]:value}))}/>
     <div className={s.row}>
      <Button onClick={()=>void decide(item,"CONFIRMED")} disabled={pending===item.id}>{t("Confirmar revisión")}</Button>
      <Button variant="secondary" onClick={()=>void decide(item,"DISPUTED")} disabled={pending===item.id}>{t("Disputar entrada")}</Button>
     </div>
    </div>}
    {item.self&&<p className={s.muted}>{t("Otro responsable debe revisar tu propia entrada.")}</p>}
   </div>
  </li>)}</ul>
 </section>;
}
