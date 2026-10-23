"use client";

import {useEffect,useRef,useState} from "react";
import Link from "next/link";

type MobileNotice = {id:string;title:string;href:string;at:string;read:boolean};

function internalHref(value: unknown): string | null {
  if(typeof value!=="string" || value.length>512 || !value.startsWith("/") ||
    value.startsWith("//") || /[\u0000-\u001f\\]/.test(value)) return null;
  try {
    const url=new URL(value, "https://garciloga.invalid");
    if(url.origin!=="https://garciloga.invalid") return null;
    return url.pathname+url.search;
  } catch {return null;}
}

function safeNotice(value: unknown): MobileNotice | null {
  if(!value || typeof value!=="object") return null;
  const item=value as Record<string,unknown>;
  const href=internalHref(item.href);
  if(!href || typeof item.id!=="string" || item.id.length>160 ||
    typeof item.title!=="string" || item.title.length>200 ||
    typeof item.at!=="string" || item.at.length>80 ||
    typeof item.read!=="boolean") return null;
  return {id:item.id,title:item.title,href,at:item.at,read:item.read};
}

export default function MobileNotices(){
  const [items,setItems]=useState<MobileNotice[]>([]);
  const [state,setState]=useState<"idle"|"loading"|"ready"|"error">("idle");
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
      const selected=json.notices.slice(0,150).map(safeNotice).filter((n):n is MobileNotice=>n!==null);
      if(c.signal.aborted)return;
      setItems(selected.filter(n=>!n.read).slice(0,5));
      setState("ready");
    }catch{
      if(!c.signal.aborted){setItems([]);setState("error");}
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
    {state==="error" && <p role="status">No pudimos consultar los avisos. Puedes intentar de nuevo.</p>}
    <Link href="/notifications">Abrir bandeja completa →</Link>
  </section>;
}
