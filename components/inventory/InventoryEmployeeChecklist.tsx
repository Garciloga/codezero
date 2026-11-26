"use client";
import {useEffect,useState} from "react";
import {buildChecklist,loadEquipmentPage,mergeEquipmentPages,type ChecklistItem,type EquipmentPage} from "../../lib/inventory/employee.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
const badge:Record<ChecklistItem["status"],string>={done:"Listo",pending:"Pendiente",attention:"Atender"};
type Pages={assets:EquipmentPage;documents:EquipmentPage;incidents:EquipmentPage};
const PAGE_LIMIT=50;
export function InventoryEmployeeChecklist({rpc,organizationId,employeeId,mode}:{rpc:InventoryRpc;organizationId:string;employeeId:string;mode:"onboarding"|"offboarding"}){
 const [state,setState]=useState<{items:ChecklistItem[];open:number;note:string}|null>(null);const [error,setError]=useState<string|null>(null);const [retry,setRetry]=useState(0);
 const [pages,setPages]=useState<Pages|null>(null);const [loadingMore,setLoadingMore]=useState(false);const [moreError,setMoreError]=useState<string|null>(null);
 useEffect(()=>{let a=true;setState(null);setError(null);setPages(null);setMoreError(null);
  Promise.all((["assets","documents","incidents"] as const).map(s=>loadEquipmentPage(rpc,organizationId,employeeId,s,null,PAGE_LIMIT)))
   .then(([assets,documents,incidents])=>{if(!a)return;const merged=mergeEquipmentPages({assets,documents,incidents});setPages({assets,documents,incidents});setState(buildChecklist(mode,merged.dossier))})
   .catch((e:unknown)=>{if(a)setError(e instanceof Error?e.message:"No se pudo consultar el equipo de la persona.")});
  return()=>{a=false}},[rpc,organizationId,employeeId,mode,retry]);
 async function loadMore(){
  if(!pages||loadingMore)return;setLoadingMore(true);setMoreError(null);
  try{
   const next:Pages={...pages};
   for(const s of (["assets","documents","incidents"] as const)){
    const p=pages[s];if(!p.nextCursor)continue;
    const page=await loadEquipmentPage(rpc,organizationId,employeeId,s,p.nextCursor,PAGE_LIMIT);
    next[s]={section:s,items:[...p.items,...page.items],total:page.total,nextCursor:page.nextCursor};
   }
   const merged=mergeEquipmentPages(next);setPages(next);setState(buildChecklist(mode,merged.dossier));
  }catch(e){setMoreError(e instanceof Error?e.message:"No se pudo cargar más equipo.")}
  finally{setLoadingMore(false)}
 }
 const hasMore=pages&&(pages.assets.nextCursor!==null||pages.documents.nextCursor!==null||pages.incidents.nextCursor!==null);
 const shownTotal=pages?pages.assets.items.length+pages.documents.items.length+pages.incidents.items.length:0;
 const grandTotal=pages?pages.assets.total+pages.documents.total+pages.incidents.total:0;
 return <section aria-label={mode==="onboarding"?"Equipo de incorporación":"Equipo pendiente de devolución"} className="min-w-0 space-y-2">
  <h3 className="font-semibold">{mode==="onboarding"?"Equipo de incorporación":"Equipo pendiente de devolución"}</h3>
  {error?<p role="alert" className="text-sm">{error} <button type="button" className="underline" onClick={()=>setRetry(v=>v+1)}>Reintentar</button></p>:!state?<p role="status" className="text-sm">Consultando equipo…</p>:<>
   <p className="text-sm">{state.open===0?"Todo en orden.":`${state.open} pendiente${state.open===1?"":"s"}.`}</p>
   <ul className="space-y-2">{state.items.map(i=><li key={i.key} className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-300/60 p-2 text-sm dark:border-slate-700"><span className={"shrink-0 rounded-full border px-2 text-xs "+(i.status==="done"?"border-emerald-600/50":i.status==="attention"?"border-amber-600/60":"border-slate-400/60")}>{badge[i.status]}</span><span className="min-w-0"><span className="block break-words font-medium">{i.label}</span><span className="block break-words text-xs opacity-80">{i.detail}</span></span></li>)}</ul>
   {hasMore?<div className="space-y-1"><p role="status" className="text-xs opacity-80">Se muestran {shownTotal} de {grandTotal} registros del expediente.</p><button type="button" disabled={loadingMore} onClick={loadMore} className="rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-50 dark:border-slate-700">{loadingMore?"Cargando…":"Cargar más equipo"}</button>{moreError?<p role="alert" className="text-sm">{moreError}</p>:null}</div>:null}
   <p className="text-xs opacity-70">{state.note} Registra entregas y devoluciones en Inventory 360°; el acuse se genera desde la ficha del activo.</p></>}
 </section>;
}
