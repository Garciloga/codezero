"use client";
import LocalizedClient from "../../components/localization/client";
import {useCallback,useEffect,useState} from "react";
import {OfficeQr} from "./qr-code";
import s from "../asistencia.module.css";
import { Button } from "../../ui";
type Code={token:string;url:string;expiresAt:string};
export function PresenceStation({organizationId,branchId,branchName}:{organizationId:string;branchId:string;branchName:string}){
 const [code,setCode]=useState<Code|null>(null),[error,setError]=useState("");
 const [updating,setUpdating]=useState(false);
 const [display,setDisplay]=useState<{url:string;expiresAt:string}|null>(null),[displayError,setDisplayError]=useState(""),[creatingDisplay,setCreatingDisplay]=useState(false);
 const [copyStatus,setCopyStatus]=useState("");
 async function createDisplay(){
  setCreatingDisplay(true);setDisplayError("");setDisplay(null);setCopyStatus("");
  try{
   const response=await fetch("/api/v1/presence/station",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({organizationId,branchId,mode:"display"})});
   const data=await response.json();
   if(!response.ok||typeof data.path!=="string"||!data.path.startsWith("/presence-screen#"))throw new Error("No se pudo generar el acceso.");
   setDisplay({url:window.location.origin+data.path,expiresAt:data.expiresAt});
  }catch{setDisplayError("No se pudo generar el enlace. Comprueba la conexión y los permisos.");}
  finally{setCreatingDisplay(false);}
 }
 async function copyDisplay(){if(!display)return;try{await navigator.clipboard.writeText(display.url);setCopyStatus("Enlace copiado.");}catch{setCopyStatus("Selecciona y copia el enlace manualmente.");}}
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
 return <LocalizedClient><section className={s.panel} style={{maxWidth:670,margin:"0 auto",textAlign:"center"}}>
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
  <div style={{marginTop:24,padding:16,border:"1px solid var(--border, #c8d6ce)",borderRadius:12,textAlign:"left"}}>
   <h2>Pantalla independiente del QR</h2>
   <p className={s.muted}>Para una tablet, monitor o recepción. No requiere iniciar sesión en el dispositivo. El enlace completo es privado y vence a las 12 horas. Si se recarga o se cierra la pantalla, vuelve a abrir el enlace completo.</p>
   <Button onClick={()=>void createDisplay()} disabled={creatingDisplay}>{creatingDisplay?"Generando…":"Generar enlace privado"}</Button>
   {displayError&&<p role="alert">{displayError}</p>}
   {display&&<div style={{display:"grid",gap:10,marginTop:12}}>
    <label>Enlace completo de activación<input aria-label="Enlace completo de activación" readOnly value={display.url} onFocus={e=>e.currentTarget.select()} style={{width:"100%",boxSizing:"border-box"}}/></label>
    <div className={s.row}>
     <a className={s.btn} href={display.url} target="_blank" rel="noopener noreferrer">Abrir QR en nueva pestaña</a>
     <Button variant="secondary" onClick={()=>void copyDisplay()}>Copiar enlace</Button>
    </div>
    <p role="status" className={s.muted}>{copyStatus||"Vence: "+new Date(display.expiresAt).toLocaleString()}</p>
   </div>}
  </div>
  <p className={s.muted}>Esta pantalla debe permanecer bajo control de la empresa. No muestra datos personales de empleados.</p>
 </section></LocalizedClient>;
}
