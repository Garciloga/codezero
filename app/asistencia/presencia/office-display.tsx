"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {presenceQrMatrix} from "../../../lib/time-tracking/presence-qr";
import s from "../asistencia.module.css";
type Office={id:string;name:string};
type Token={token:string;qrUrl:string;expiresAt:string};
function Qr({url}:{url:string}){
 const matrix=useMemo(()=>presenceQrMatrix(url),[url]);
 return <svg width={296} height={296} viewBox="0 0 37 37" role="img" aria-label="Código QR temporal para registrar presencia" style={{maxWidth:"100%",background:"#fff",borderRadius:14,padding:8}}>
  <rect x="0" y="0" width="37" height="37" fill="#fff"/>
  {matrix.flatMap((line,y)=>line.map((on,x)=>on?<rect key={y+"-"+x} x={x+4} y={y+4} width="1" height="1" fill="#111827"/>:null))}
 </svg>;
}
export function OfficePresenceDisplay({organizationId,offices,initialBranch}:{organizationId:string;offices:Office[];initialBranch:string}){
 const [branchId,setBranchId]=useState(initialBranch||offices[0]?.id||"");
 const [token,setToken]=useState<Token|null>(null),[error,setError]=useState("");
 const [now,setNow]=useState(Date.now());
 const refresh=useCallback(async()=>{
  if(!branchId||document.visibilityState==="hidden")return;
  try{
   const response=await fetch("/api/v1/presence/display",{
    method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({organizationId,branchId}),cache:"no-store"
   });
   const data=await response.json();
   if(!response.ok){setToken(null);setError(data.error==="PRESENCE_OFFICE_DISABLED"?
     "Activa Presence Shield en Configuración para esta sucursal.":"No se pudo actualizar el QR.");return;}
   setToken(data as Token);setError("");
  }catch{setToken(null);setError("No hay conexión para renovar el código QR.");}
 },[organizationId,branchId]);
 useEffect(()=>{void refresh();const poll=setInterval(()=>void refresh(),25_000);
  const tick=setInterval(()=>setNow(Date.now()),1_000);
  const visible=()=>{if(document.visibilityState==="visible")void refresh();};
  document.addEventListener("visibilitychange",visible);
  return()=>{clearInterval(poll);clearInterval(tick);document.removeEventListener("visibilitychange",visible);};
 },[refresh]);
 const remaining=token?Math.max(0,Math.ceil((Date.parse(token.expiresAt)-now)/1_000)):0;
 return <section className={s.panel} style={{textAlign:"center"}}>
  <h2>QR dinámico de recepción</h2>
  <p className={s.muted}>Proyecta este QR desde un equipo administrado. No dejes una sesión de administrador abierta en una pantalla pública ni compartas capturas del código.</p>
  <label>Sucursal <select className={s.input} value={branchId}
   onChange={e=>{setBranchId(e.target.value);setToken(null);}}>
   {offices.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
  </select></label>
  {token&&remaining>0?<div style={{display:"grid",justifyItems:"center",gap:12,marginTop:20}}>
   <Qr url={token.qrUrl}/>
   <p className={s.name}>Escanea con la cámara del celular y confirma la entrada en Garciloga.</p>
   <p className={s.muted}>Código temporal: <strong>{token.token}</strong></p>
   <p role="status" className={s.muted}>Caduca en {remaining} segundos · renovación automática</p>
  </div>:<p role="status" className={s.muted}>{error||"Renovando QR. El código anterior ya no debe utilizarse."}</p>}
  <p className={s.muted}>También puede introducirse el código manualmente en Clock In. GPS y QR deben coincidir con la sucursal.</p>
  <button className={s.btnGhost} type="button" disabled={!branchId} onClick={()=>void refresh()}>Renovar ahora</button>
 </section>;
}
