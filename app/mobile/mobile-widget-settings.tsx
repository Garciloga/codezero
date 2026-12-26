"use client";
import {useEffect,useState} from "react";
import {isNativeApp,onNative} from "./native-bridge";
import { Button } from "../ui";
import {useLanguage} from "../components/localization/provider";

/**
 * M7: widget privado. Paso 1 identifica el teléfono; paso 2 emite el token; paso 3 (otro toque) lo
 * entrega a la app. El widget solo muestra conteos y una fecha, y se puede retirar en cualquier momento.
 */
export default function MobileWidgetSettings(){
 const {t}=useLanguage();
 const [native,setNative]=useState(false);
 const [device,setDevice]=useState<{platform:"android"|"ios";installationId:string}|null>(null);
 const [token,setToken]=useState<string|null>(null);
 const [status,setStatus]=useState("");
 useEffect(()=>{setNative(isNativeApp());return onNative(e=>{
  if(e.type==="device")setDevice({platform:e.platform,installationId:e.installationId});
  if(e.type==="widget-saved"){setToken(null);setStatus(t("Listo: el widget mostrará tus pendientes. Puede tardar unos minutos en actualizarse."));}
  if(e.type==="widget-cleared")setStatus(t("El widget volvió a la versión pública, sin datos tuyos."));
 });},[]);
 async function issue(){
  if(!device)return;
  const res=await fetch("/api/mobile/widget-token",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(device)}).catch(()=>null);
  const body=res?.ok?await res.json().catch(()=>null) as {token?:string}|null:null;
  if(body?.token){setToken(body.token);setStatus(t("Último paso: toca «Guardar en el widget»."));}else setStatus(t("No pudimos preparar el widget. Inténtalo de nuevo."));
 }
 async function revoke(){
  if(!device)return;
  const res=await fetch("/api/mobile/widget-token",{method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({installationId:device.installationId})}).catch(()=>null);
  setStatus(res?.ok?t("Acceso del widget retirado. Toca «Limpiar widget» para quitar los datos del teléfono."):t("No pudimos retirar el acceso. Inténtalo de nuevo."));
 }
 if(!native)return <section className="card mobile-widget-settings"><h2>{t("Widget con tus pendientes")}</h2><p className="muted">{t("Disponible en las apps Android e iOS de Garciloga.")}</p></section>;
 return <section className="card mobile-widget-settings" aria-labelledby="widget-title"><h2 id="widget-title">{t("Widget con tus pendientes")}</h2>
  <p>{t("El widget puede mostrar cuántas asignaciones tienes pendientes, cuántas vencen esta semana y cuántos avisos no has leído. No muestra tu nombre, tu empresa, títulos ni calificaciones. El acceso vence en 30 días.")}</p>
  <ol className="mobile-widget-steps">
   <li><a className="btn secondary" href="garciloga://device/identify">{t("1. Identificar este teléfono")}</a>{device&&<span className="muted">{" "}{t("· listo")}</span>}</li>
   <li><Button variant="secondary" disabled={!device} onClick={issue}>{t("2. Preparar acceso del widget")}</Button></li>
   <li>{token?<a className="btn" href={"garciloga://widget/token?value="+encodeURIComponent(token)}>{t("3. Guardar en el widget")}</a>:<span className="muted">{t("3. Guardar en el widget")}</span>}</li>
  </ol>
  <p className="mobile-widget-actions"><Button variant="secondary" disabled={!device} onClick={revoke}>{t("Retirar acceso")}</Button> <a className="btn secondary" href="garciloga://widget/clear">{t("Limpiar widget")}</a></p>
  <p role="status" aria-live="polite">{status}</p>
 </section>;
}
