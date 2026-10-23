"use client";

import {useEffect,useRef,useState} from "react";
import Link from "next/link";

import {safeMobileNotice,type MobileNotice} from "../../lib/mobile-notice-links";

export default function MobileNotices(){
  const [items,setItems]=useState<MobileNotice[]>([]);
  const [state,setState]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [incomplete,setIncomplete]=useState(false);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function refresh(){
    controller.current?.abort();
    const c=new AbortController();controller.current=c;
    setState("loading");
    try{
      const response=await fetch("/api/notifications",{
        method:"GET",credentials:"same-origin",cache:"no-store",signal:c.signal,
        headers:{"Accept":"application/json"}
      });
      if(!response.ok) throw new Error("NOTICES_UNAVAILABLE");
      const json=await response.json() as {notices?:unknown;incomplete?:unknown};
      if(!Array.isArray(json.notices)) throw new Error("INVALID_NOTICES");
      const selected=json.notices.slice(0,150).map(safeMobileNotice).filter((n):n is MobileNotice=>n!==null);
      if(c.signal.aborted)return;
      setItems(selected.filter(n=>!n.read).slice(0,5));
      setIncomplete(json.incomplete===true);
      setState("ready");
    }catch{
      if(!c.signal.aborted){setItems([]);setIncomplete(false);setState("error");}
    }
  }
  return <section className="mobile-lab-card mobile-lab-notices" aria-labelledby="mobile-notices-title">
    <div className="mobile-lab-head">
      <h2 id="mobile-notices-title">Avisos de tu cuenta</h2><span>En la app</span>
    </div>
    <p>Consulta manual de asignaciones, revisiones y mensajes recientes. No son notificaciones push.</p>
    <button type="button" onClick={refresh} disabled={state==="loading"}>
      {state==="loading"?"Consultando…":state==="ready"?"Actualizar avisos":"Consultar avisos"}
    </button>
    {state==="ready" && (items.length
      ? <ul className="mobile-lab-notice-list">{items.map(n=><li key={n.id}>
          <Link href={n.href}>{n.title}</Link>
        </li>)}</ul>
      : <p role="status">No hay avisos pendientes en los resultados disponibles.</p>)}
    {state==="ready" && incomplete && <p role="status">Algunas fuentes de avisos no respondieron; consulta también la bandeja completa.</p>}
    {state==="error" && <p role="status">No pudimos consultar los avisos. Puedes intentar de nuevo.</p>}
    <Link href="/notifications">Abrir bandeja completa →</Link>
  </section>;
}
