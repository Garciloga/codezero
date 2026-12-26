"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useRef,useState} from "react";
import {reportIncident} from "../../lib/inventory/employee.mjs";
import {readIncidents} from "../../lib/inventory/lifecycle.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
const kinds:[string,string][]=[["damage","Daño"],["loss","Pérdida o robo"],["malfunction","Falla"],["other","Otro"]];
const label=(k:string)=>kinds.find(x=>x[0]===k)?.[1]??k;
export function MyInventoryIncidents({rpc,organizationId,assets}:{rpc:InventoryRpc;organizationId:string;assets:{id:string;name:string;tag:string}[]}){
 const [asset,setAsset]=useState("");const [kind,setKind]=useState("");const [text,setText]=useState("");const [busy,setBusy]=useState(false);const [msg,setMsg]=useState<{ok:boolean;message:string}|null>(null);
 const [draft,setDraft]=useState("");const [search,setSearch]=useState("");
 const [cursors,setCursors]=useState<(string|null)[]>([null]);const cursor=cursors.at(-1)??null;
 const [page,setPage]=useState<Awaited<ReturnType<typeof readIncidents>>|null>(null);
 const [error,setError]=useState<string|null>(null);const [reload,setReload]=useState(0);const req=useRef<{fp:string;id:string}|null>(null);
 useEffect(()=>{
  let active=true;setPage(null);setError(null);
  readIncidents(rpc,organizationId,null,cursor,search).then(result=>{if(active)setPage(result)})
   .catch(e=>{if(active)setError(e instanceof Error?e.message:"No se pudieron cargar las incidencias.")});
  return()=>{active=false};
 },[rpc,organizationId,cursor,search,reload]);
 async function send(){setMsg(null);const fp=JSON.stringify([asset,kind,text.trim()]);if(req.current?.fp!==fp)req.current={fp,id:crypto.randomUUID()};
  setBusy(true);try{const r=await reportIncident(rpc,organizationId,{asset_id:asset,kind,description:text},req.current.id);if(r.ok){req.current=null;setText("");setKind("");setMsg({ok:true,message:"Incidencia enviada al responsable de inventario."});setCursors([null]);setDraft("");setSearch("");setReload(v=>v+1)}else setMsg({ok:false,message:r.message})}finally{setBusy(false)}}
 return <LocalizedClient><section aria-label="Reportar incidencia" className="space-y-3"><h2 className="text-lg font-semibold">Reportar incidencia</h2>
  {assets.length===0?<p className="text-sm opacity-80">Solo puedes reportar equipos que tienes asignados.</p>:<fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
   <label className="text-sm">Equipo<select value={asset} onChange={e=>setAsset(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"><option value="">Seleccionar</option>{assets.map(a=><option translate="no" key={a.id} value={a.id}>{a.name} · {a.tag}</option>)}</select></label>
   <label className="text-sm">Tipo<select value={kind} onChange={e=>setKind(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"><option value="">Seleccionar</option>{kinds.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="text-sm sm:col-span-2">Qué pasó<textarea maxLength={1000} value={text} onChange={e=>setText(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"/></label>
   <button type="button" onClick={send} disabled={busy||!asset||!kind||!text.trim()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:w-fit">{busy?"Enviando…":"Enviar incidencia"}</button></fieldset>}
  {msg?<p role={msg.ok?"status":"alert"} className="text-sm">{msg.message}</p>:null}
  <h3 className="font-semibold">Mis incidencias</h3>
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setCursors([null])}}>
   <input type="search" maxLength={100} value={draft} onChange={e=>setDraft(e.target.value)} aria-label="Buscar incidencias por equipo" placeholder="Código o nombre del equipo" className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-900"/>
   <button type="submit" className="rounded-xl border px-3 py-2 text-sm">Buscar incidencias</button>
  </form>
  {error?<p role="alert" className="text-sm">{error} <button type="button" className="underline" onClick={()=>setReload(v=>v+1)}>Reintentar</button></p>
   :!page?<p role="status" className="text-sm">Consultando incidencias…</p>
   :page.items.length===0?<p className="text-sm opacity-80">No hay incidencias que coincidan.</p>
   :<ul className="space-y-1 text-sm">{page.items.map(i=><li key={i.id} className="break-words border-b border-slate-300/40 py-1 dark:border-slate-700">{label(i.kind)} · <span translate="no">{i.asset_name}</span> · {i.status==="open"?"Abierta":"Atendida"}{i.resolution?` · ${i.resolution}`:""}</li>)}</ul>}
  {cursors.length>1||page?.nextCursor?<div className="flex flex-wrap items-center gap-3 text-sm">
   <button type="button" disabled={cursors.length===1||(!page&&!error)} onClick={()=>setCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2 disabled:opacity-40">Anterior</button>
   <span>Página {cursors.length}</span>
   <button type="button" disabled={!page?.nextCursor} onClick={()=>{if(page?.nextCursor)setCursors(v=>[...v,page.nextCursor])}} className="rounded-xl border px-3 py-2 disabled:opacity-40">Siguiente</button>
  </div>:null}
 </section></LocalizedClient>;
}
