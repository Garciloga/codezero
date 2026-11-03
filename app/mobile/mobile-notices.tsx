"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";

import {safeMobileNotice,type MobileNotice} from "../../lib/mobile-notice-links";

export default function MobileNotices(){
  const [items,setItems]=useState<MobileNotice[]>([]);
  const [state,setState]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [incomplete,setIncomplete]=useState(false);
  const [watchWhileOpen,setWatchWhileOpen]=useState(false);
  const [newCount,setNewCount]=useState(0);
  const lastRefresh=useRef(0);
  const baseline=useRef<Set<string>|null>(null);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const refresh=useCallback(async()=>{
    lastRefresh.current=Date.now();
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
      const unread=selected.filter(n=>!n.read);
      if(baseline.current){
        setNewCount(unread.filter(item=>!baseline.current!.has(item.id)).length);
      }else setNewCount(0);
      baseline.current=new Set(unread.map(item=>item.id));
      setItems(unread.slice(0,5));
      setIncomplete(json.incomplete===true);
      setState("ready");
    }catch{
      if(!c.signal.aborted){setItems([]);setIncomplete(false);setState("error");}
    }
  },[]);
  useEffect(()=>{
    if(!watchWhileOpen)return;
    void refresh();
    const resume=()=>{
      // Never poll in background; refresh only on return, at most every 2 minutes.
      if(!document.hidden && Date.now()-lastRefresh.current>=120_000)void refresh();
    };
    document.addEventListener("visibilitychange",resume);
    return ()=>document.removeEventListener("visibilitychange",resume);
  },[watchWhileOpen,refresh]);
  return <section className="mobile-lab-card mobile-lab-notices" aria-labelledby="mobile-notices-title">
    <div className="mobile-lab-head">
      <h2 id="mobile-notices-title">Avisos de tu cuenta</h2><span>En la app</span>
    </div>
    <p>Consulta avisos de tu cuenta. Puedes activar una revisión al volver a la app, sin búsquedas continuas ni notificaciones cuando está cerrada.</p>
    <label className="mobile-lab-switch"><input type="checkbox" checked={watchWhileOpen} onChange={event=>{baseline.current=null;setNewCount(0);setWatchWhileOpen(event.target.checked);}}/>
      Revisar avisos al volver a la aplicación
    </label>
    {newCount>0 && watchWhileOpen && <p role="status" aria-live="polite">Hay {newCount} aviso(s) nuevo(s) desde la última consulta.</p>}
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
    <small>Los avisos se consultan solo con la app abierta. Las notificaciones push necesitan el permiso del teléfono y un proveedor de envíos configurado.</small>
    <Link href="/notifications">Abrir bandeja completa →</Link>
  </section>;
}
