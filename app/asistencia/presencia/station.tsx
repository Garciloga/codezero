"use client";
import {useCallback,useEffect,useState} from "react";
import {OfficeQr} from "./qr-code";
import s from "../asistencia.module.css";
import { Button } from "../../ui";
type Code={token:string;url:string;expiresAt:string};
export function PresenceStation({organizationId,branchId,branchName}:{organizationId:string;branchId:string;branchName:string}){
 const [code,setCode]=useState<Code|null>(null),[error,setError]=useState("");
 const [updating,setUpdating]=useState(false);
 const refresh=useCallback(async()=>{
  if(document.visibilityState==="hidden")return;
  setUpdating(true);
  try{
   const r=await fetch("/api/v1/presence/station",{method:"POST",credentials:"same-origin",
    cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({organizationId,branchId})});
   const j=await r.json();
   if(!r.ok)throw new Error(j.error??"PRESENCE_CHALLENGE_UNAVAILABLE");
   setCode(j);setError("");
  }catch(e){setError(String(e instanceof Error?e.message:e));setCode(null);}
  finally{setUpdating(false);}
 },[organizationId,branchId]);
 useEffect(()=>{
  void refresh();
  const id=setInterval(()=>void refresh(),25000);
  const visible=()=>{if(document.visibilityState==="visible")void refresh();};
  document.addEventListener("visibilitychange",visible);
  return()=>{clearInterval(id);document.removeEventListener("visibilitychange",visible);};
 },[refresh]);
 return <section className={s.panel} style={{maxWidth:670,margin:"0 auto",textAlign:"center"}}>
  <p className={s.eyebrow}>GARCILOGA · PRESENCE SHIELD</p>
  <h1>Acceso presencial · {branchName}</h1>
  <p className={s.muted}>Escanea este QR con la cámara de tu teléfono y registra tu entrada desde Garciloga. También debes estar dentro del radio autorizado.</p>
  {code?<div style={{display:"grid",justifyItems:"center",gap:16}}>
   <OfficeQr value={code.url}/>
   <p className={s.muted}>QR temporal. Se actualiza cada 25 segundos; el código anterior vence automáticamente.</p>
   <a href={code.url} className={s.btnGhost}>Abrir enlace de prueba en este dispositivo</a>
  </div>:<p role="status" className={s.muted}>{error||"Preparando código…"}</p>}
  <div className={s.row} style={{justifyContent:"center"}}>
   <Button variant="secondary" onClick={()=>void refresh()} disabled={updating}>Renovar QR</Button>
  </div>
  <p className={s.muted}>Esta pantalla debe permanecer bajo control de la empresa. No muestra datos personales de empleados.</p>
 </section>;
}
