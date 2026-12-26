"use client";
import LocalizedClient from "./localization/client";
import {useEffect,useState} from "react";

/** Browser-provided installation prompt; never requests an APK or bypasses Android security. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome:"accepted"|"dismissed";platform:string}>;
};
export default function AndroidWebInstall(){
  const [promptEvent,setPromptEvent]=useState<InstallPromptEvent|null>(null);
  const [installed,setInstalled]=useState(false);
  const [instructions,setInstructions]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia("(display-mode: standalone)");
    const sync=()=>setInstalled(media.matches || Boolean((navigator as Navigator & {standalone?:boolean}).standalone));
    const onPrompt=(event:Event)=>{
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled=()=>{setInstalled(true);setPromptEvent(null);};
    sync();
    media.addEventListener?.("change",sync);
    window.addEventListener("beforeinstallprompt",onPrompt);
    window.addEventListener("appinstalled",onInstalled);
    return ()=>{
      media.removeEventListener?.("change",sync);
      window.removeEventListener("beforeinstallprompt",onPrompt);
      window.removeEventListener("appinstalled",onInstalled);
    };
  },[]);
  async function install(){
    if(!promptEvent){setInstructions(true);return;}
    const event=promptEvent;
    setPromptEvent(null);
    try{
      await event.prompt();
      const choice=await event.userChoice;
      if(choice.outcome!=="accepted")setInstructions(true);
    }catch{setInstructions(true);}
  }
  return <LocalizedClient><div className="g-download-web-install">
    {installed?<p role="status">Garciloga ya está instalada como aplicación web en este dispositivo.</p>:<>
      <button type="button" className="btn accent" onClick={install}>Instalar Garciloga desde el navegador</button>
      <p className="muted">Instala el acceso a Garciloga desde Chrome en Android. No es un archivo APK y requiere conexión a Internet para las funciones de la plataforma.</p>
      {instructions&&<p role="status">En Chrome para Android, abre el menú ⋮ y elige <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>. Si la opción no aparece, puedes usar Garciloga desde el navegador.</p>}
    </>}
  </div></LocalizedClient>;
}
