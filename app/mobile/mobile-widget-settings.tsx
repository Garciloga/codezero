"use client";
import {useEffect,useState} from "react";
import {isNativeApp,onNative} from "./native-bridge";

/**
 * M7: widget privado. Paso 1 identifica el teléfono; paso 2 emite el token; paso 3 (otro toque) lo
 * entrega a la app. El widget solo muestra conteos y una fecha, y se puede retirar en cualquier momento.
 */
export default function MobileWidgetSettings(){
 const [native,setNative]=useState(false);
 const [device,setDevice]=useState<{platform:"android"|"ios";installationId:string}|null>(null);
 const [token,setToken]=useState<string|null>(null);
 const [status,setStatus]=useState("");
 useEffect(()=>{setNative(isNativeApp());return onNative(e=>{
  if(e.type==="device")setDevice({platform:e.platform,installationId:e.installationId});
  if(e.type==="widget-saved"){setToken(null);setStatus("Listo: el widget mostrará tus pendientes. Puede tardar unos minutos en actualizarse.");}
  if(e.type==="widget-cleared")setStatus("El widget volvió a la versión pública, sin datos tuyos.");
 });},[]);
 async function issue(){
  if(!device)return;
  const res=await fetch("/api/mobile/widget-token",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(device)}).catch(()=>null);
  const body=res?.ok?await res.json().catch(()=>null) as {token?:string}|null:null;
  if(body?.token){setToken(body.token);setStatus("Último paso: toca «Guardar en el widget».");}else setStatus("No pudimos preparar el widget. Inténtalo de nuevo.");
 }
 async function revoke(){
  if(!device)return;
  const res=await fetch("/api/mobile/widget-token",{method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({installationId:device.installationId})}).catch(()=>null);
  setStatus(res?.ok?"Acceso del widget retirado. Toca «Limpiar widget» para quitar los datos del teléfono.":"No pudimos retirar el acceso. Inténtalo de nuevo.");
 }
 if(!native)return <section className="card mobile-widget-settings"><h2>Widget con tus pendientes</h2><p className="muted">Disponible en las apps Android e iOS de Garciloga.</p></section>;
 return <section className="card mobile-widget-settings" aria-labelledby="widget-title"><h2 id="widget-title">Widget con tus pendientes</h2>
  <p>El widget puede mostrar cuántas asignaciones tienes pendientes, cuántas vencen esta semana y cuántos avisos no has leído. No muestra tu nombre, tu empresa, títulos ni calificaciones. El acceso vence en 30 días.</p>
  <ol className="mobile-widget-steps">
   <li><a className="btn secondary" href="garciloga://device/identify">1. Identificar este teléfono</a>{device&&<span className="muted"> · listo</span>}</li>
   <li><button type="button" className="btn secondary" disabled={!device} onClick={issue}>2. Preparar acceso del widget</button></li>
   <li>{token?<a className="btn" href={"garciloga://widget/token?value="+encodeURIComponent(token)}>3. Guardar en el widget</a>:<span className="muted">3. Guardar en el widget</span>}</li>
  </ol>
  <p className="mobile-widget-actions"><button type="button" className="btn secondary" disabled={!device} onClick={revoke}>Retirar acceso</button> <a className="btn secondary" href="garciloga://widget/clear">Limpiar widget</a></p>
  <p role="status" aria-live="polite">{status}</p>
 </section>;
}
