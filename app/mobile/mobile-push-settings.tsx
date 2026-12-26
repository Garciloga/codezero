"use client";
import {useEffect,useState} from "react";
import {isNativeApp,onNative} from "./native-bridge";
import { Button, Checkbox } from "../ui";
import {useLanguage} from "../components/localization/provider";
const CATEGORIES:[string,string][]=[["assignment","Asignaciones"],["review","Revisiones"],["message","Mensajes de compañía"],["mentoring","Mentorías"],["ticket","Respuestas de soporte"],["weekly","Casos semanales"],["workshop","Talleres guiados"],["news","Novedades"]];
const ERRORS:Record<string,string>={PERMISSION_DENIED:"El teléfono no dio permiso de notificaciones. Actívalo en los ajustes del sistema.",NOT_CONFIGURED:"Esta versión de la app todavía no tiene el servicio de avisos configurado.",UNAVAILABLE:"No pudimos obtener el registro de avisos del teléfono."};

/** M2: consentimiento por categoría y registro del token push de este teléfono. */
export default function MobilePushSettings(){
 const {t}=useLanguage();
 const [native,setNative]=useState(false);
 const [selected,setSelected]=useState<string[]>(["assignment","review","message"]);
 const [installation,setInstallation]=useState<string|null>(null);
 const [status,setStatus]=useState("");
 useEffect(()=>{setNative(isNativeApp());return onNative(async e=>{
  if(e.type==="push-error"){setStatus(t(ERRORS[e.reason]??ERRORS.UNAVAILABLE));return;}
  if(e.type!=="push-token")return;
  setInstallation(e.installationId);
  const categories=(document.querySelectorAll<HTMLInputElement>("input[name=push-category]:checked")).length?[...document.querySelectorAll<HTMLInputElement>("input[name=push-category]:checked")].map(i=>i.value):[];
  if(!categories.length){setStatus(t("Elige al menos un tipo de aviso."));return;}
  const res=await fetch("/api/mobile/push",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({platform:e.platform,installationId:e.installationId,token:e.token,categories})}).catch(()=>null);
  setStatus(res?.ok?t("Avisos activados en este teléfono. Solo dirán que hay algo nuevo; el detalle lo ves dentro de la app."):t("No pudimos activar los avisos. Inténtalo de nuevo."));
 });},[]);
 async function disable(){
  if(!installation){setStatus(t("Primero toca «Activar avisos» para identificar este teléfono."));return;}
  const res=await fetch("/api/mobile/push",{method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({installationId:installation})}).catch(()=>null);
  setStatus(res?.ok?t("Avisos desactivados en este teléfono."):t("No pudimos desactivar los avisos. Inténtalo de nuevo."));
 }
 if(!native)return <section className="card mobile-push-settings"><h2>{t("Avisos en el teléfono")}</h2><p className="muted">{t("Disponible en las apps Android e iOS de Garciloga.")}</p></section>;
 return <section className="card mobile-push-settings" aria-labelledby="push-title"><h2 id="push-title">{t("Avisos en el teléfono")}</h2>
  <p>{t("Recibe un aviso cuando haya algo nuevo. En la pantalla bloqueada solo dirá el tipo de aviso, nunca nombres, títulos ni calificaciones. Puedes desactivarlo cuando quieras.")}</p>
  <fieldset className="mobile-push-categories"><legend>{t("¿De qué quieres enterarte?")}</legend>
   {CATEGORIES.map(([k,label])=><Checkbox key={k} name="push-category" value={String(k)} isSelected={selected.includes(k)} onChange={e=>setSelected(c=>e?[...c,k]:c.filter(x=>x!==k))}>{t(label)}</Checkbox>)}</fieldset>
  <p className="mobile-push-actions"><a className="btn" href="garciloga://push/register" aria-disabled={!selected.length}>{t("Activar avisos")}</a> <Button variant="secondary" onClick={disable}>{t("Desactivar avisos")}</Button></p>
  <p role="status" aria-live="polite">{status}</p>
 </section>;
}
