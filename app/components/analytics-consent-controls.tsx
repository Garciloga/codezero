"use client";

import {useEffect,useState} from "react";
import {
  ANALYTICS_CONSENT_CHANGED,
  readAnalyticsChoice,
  writeAnalyticsChoice,
  type AnalyticsChoice
} from "../../lib/analytics-consent";

export default function AnalyticsConsentControls({mode="banner"}:{mode?:"banner"|"settings"}) {
  const [choice,setChoice]=useState<AnalyticsChoice|null>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const update=()=>setChoice(readAnalyticsChoice());
    update();
    setReady(true);
    window.addEventListener(ANALYTICS_CONSENT_CHANGED,update);
    window.addEventListener("storage",update);
    return ()=>{
      window.removeEventListener(ANALYTICS_CONSENT_CHANGED,update);
      window.removeEventListener("storage",update);
    };
  },[]);
  if(!ready || (mode==="banner" && choice!==null)) return null;
  function choose(next:AnalyticsChoice) {
    writeAnalyticsChoice(next);
    setChoice(readAnalyticsChoice());
  }
  return <section className="card" aria-label="Preferencias de medición opcional"
    style={mode==="banner"
      ? {position:"fixed",bottom:12,left:12,right:12,zIndex:1600,maxWidth:640,margin:"auto",boxShadow:"0 8px 35px rgba(0,0,0,.22)"}
      : {marginTop:16}}>
    <h2>Medición opcional de visitas</h2>
    <p className="muted">Utilizamos almacenamiento esencial para el funcionamiento y tus preferencias.
      La medición de visitas a ciertas páginas públicas es opcional y estará desactivada
      hasta que la aceptes. Esto no modifica los registros operativos necesarios de tu cuenta.</p>
    {mode==="settings"&&<p>Elección actual: <strong>{choice==="accepted"?"Aceptada":choice==="rejected"?"Rechazada":"Sin elegir"}</strong>.</p>}
    <div style={{display:"flex",flexWrap:"wrap",gap:10}}>
      <button className="btn secondary" type="button" onClick={()=>choose("rejected")}>
        Rechazar medición opcional
      </button>
      <button className="btn" type="button" onClick={()=>choose("accepted")}>
        Aceptar medición opcional
      </button>
    </div>
  </section>;
}
