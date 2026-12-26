"use client";

import {useEffect,useState} from "react";
import "../design-system/consent.css";
import {
  ANALYTICS_CONSENT_CHANGED,
  readAnalyticsChoice,
  writeAnalyticsChoice,
  type AnalyticsChoice
} from "../../lib/analytics-consent";
import { Button } from "../ui";
import {useLanguage} from "./localization/provider";
import {shellText} from "../../lib/horizonte/shell-text";

export default function AnalyticsConsentControls({mode="banner"}:{mode?:"banner"|"settings"}) {
  const t=shellText(useLanguage().locale);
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
  // The banner is styled by app/design-system/consent.css as a compact bottom bar.
  return <section className={mode==="banner"?"card consent-banner":"card"} aria-label={t("Preferencias de medición opcional")}
    style={mode==="banner" ? undefined : {marginTop:16}}>
    <div className="consent-copy">
    <h2>{t("Medición opcional de visitas")}</h2>
    <p className="muted">{t("Utilizamos almacenamiento esencial para el funcionamiento y tus preferencias. La medición de visitas a ciertas páginas públicas es opcional y estará desactivada hasta que la aceptes. Esto no modifica los registros operativos necesarios de tu cuenta.")}</p>
    {mode==="settings"&&<p>{t("Elección actual:")} <strong>{t(choice==="accepted"?"Aceptada":choice==="rejected"?"Rechazada":"Sin elegir")}</strong>.</p>}
    </div>
    <div className="consent-actions" style={{display:"flex",flexWrap:"wrap",gap:10}}>
      <Button variant="secondary" onClick={()=>choose("rejected")}>
        {t("Rechazar medición opcional")}
      </Button>
      <Button onClick={()=>choose("accepted")}>
        {t("Aceptar medición opcional")}
      </Button>
    </div>
  </section>;
}
