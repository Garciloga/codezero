"use client";
import {useEffect,useRef,useState} from "react";
import {readFailurePage,resolveCommandFailure,FAILURE_STATUSES} from "../../lib/inventory/command-failures.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
// Panel de operaciones fallidas (Frente 8). Es una vista de administración:
// muestra los comandos que fallaron con su request_id, su código de error y
// sus intentos. No re-ejecuta el comando original (el payload no se guarda,
// solo su hash): el reintento se hace desde la pantalla original con el mismo
// request_id, y aquí se marca el resultado como resuelto o muerto.
type Props={rpc:InventoryRpc;organizationId:string;locationId?:string|null;onBusy:(b:boolean)=>void};
type Row=Record<string,unknown>&{id:string};
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
const statusNames:Record<string,string>={pending:"Pendiente",retrying:"Reintentando",dead:"Muerto",resolved:"Resuelto"};
const d=(v:unknown)=>typeof v==="string"&&v?new Date(v).toLocaleString("es-MX"):"—";
export function InventoryCommandFailures({rpc,organizationId,locationId=null,onBusy}:Props){
 const [status,setStatus]=useState<string>("");
 const [rows,setRows]=useState<Row[]|null>(null);
 const [error,setError]=useState<string|null>(null);
 const [cursors,setCursors]=useState<(string|null)[]>([null]);
 const [next,setNext]=useState<string|null>(null);
 const [refresh,setRefresh]=useState(0);
 const [notice,setNotice]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [resolving,setResolving]=useState<string|null>(null);
 const [note,setNote]=useState("");
 const [resolveError,setResolveError]=useState<string|null>(null);
 const cursor=cursors[cursors.length-1];
 useEffect(()=>{let active=true;setRows(null);setError(null);setNext(null);
  readFailurePage(rpc,organizationId,{status:status?status as never:null,locationId,after:cursor}).then(r=>{if(active){setRows(r.items);setNext(r.nextCursor)}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"No se pudieron cargar las operaciones fallidas.")});
  return()=>{active=false}},[rpc,organizationId,locationId,status,cursor,refresh]);
 async function resolve(row:Row,target:"resolved"|"dead"){
  if(!note.trim()){setResolveError("Describe cómo se resolvió o por qué se abandona.");return}
  setResolveError(null);setBusy(true);onBusy(true);
  try{
   const r=await resolveCommandFailure(rpc,organizationId,{failure_id:row.id,status:target,note:note.trim()},crypto.randomUUID());
   if(r.ok){setNotice(target==="resolved"?"Fallo marcado como resuelto.":"Fallo marcado como muerto: ya no se reintentará.");setResolving(null);setNote("");setRefresh(v=>v+1)}
   else setResolveError(r.message);
  }finally{setBusy(false);onBusy(false)}
 }
 return <section aria-label="Operaciones fallidas" className="min-w-0 space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
  <header><h3 className="text-lg font-semibold">Operaciones fallidas</h3><p className="text-sm opacity-80">Comandos de inventario que el servidor rechazó, con su identificador de solicitud, su código de error y sus intentos. Para reintentar, repite la operación desde su pantalla original sin cambiar los datos: el mismo identificador recupera el resultado si ya se aplicó. Aquí solo se marca el resultado.</p></header>
  <div className="flex flex-wrap gap-2">
   <button type="button" aria-pressed={status===""} onClick={()=>{setStatus("");setCursors([null])}} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">Todos</button>
   {FAILURE_STATUSES.map(s=><button key={s} type="button" aria-pressed={status===s} onClick={()=>{setStatus(s);setCursors([null])}} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{statusNames[s]}</button>)}
  </div>
  {notice?<p role="status" className="text-sm">{notice}</p>:null}
  {error?<p role="alert">{error} <button type="button" className="underline" onClick={()=>setRefresh(v=>v+1)}>Reintentar</button></p>:rows===null?<p role="status">Consultando…</p>:rows.length===0?<p className="rounded-2xl border border-slate-300/60 p-4 text-sm dark:border-slate-700">No hay operaciones fallidas con este filtro.</p>:
  <ul className="space-y-2 text-sm">{rows.map(r=><li key={r.id} className="space-y-2 rounded-2xl border border-slate-300/60 bg-white/60 p-3 dark:border-slate-700 dark:bg-slate-900/50">
   <p className="break-words font-semibold">{String(r.command_kind??"")} · {statusNames[String(r.status)]??String(r.status)}</p>
   <p className="break-words text-xs opacity-80">Solicitud: {String(r.request_id??"")} · Hash: {String(r.payload_hash??"").slice(0,12)}… · Intentos: {String(r.attempts??1)}</p>
   <p className="break-words text-xs opacity-80">Error: {String(r.error_code??"")}{r.error_message?` — ${String(r.error_message)}`:""}</p>
   <p className="text-xs opacity-80">Por: {String(r.actor_name??"—")} · Primera vez: {d(r.first_seen_at)} · Última vez: {d(r.last_seen_at)}</p>
   {r.resolution_note?<p className="break-words text-xs">Resolución: {String(r.resolution_note)}</p>:null}
   {r.status==="pending"||r.status==="retrying"?<div className="flex flex-wrap gap-2">
    {resolving===r.id?<>
     <input aria-label="Nota de resolución" placeholder="Cómo se resolvió o por qué se abandona" maxLength={500} className={field+" flex-1"} value={note} onChange={e=>setNote(e.target.value)}/>
     <button type="button" disabled={busy||!note.trim()} onClick={()=>resolve(r,"resolved")} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Marcar como resuelto</button>
     <button type="button" disabled={busy||!note.trim()} onClick={()=>resolve(r,"dead")} className="rounded-xl border px-3 py-1.5 text-xs disabled:opacity-50">Marcar como muerto</button>
     <button type="button" disabled={busy} onClick={()=>{setResolving(null);setNote("");setResolveError(null)}} className="rounded-xl border px-3 py-1.5 text-xs">Cancelar</button>
    </>:<button type="button" disabled={busy} onClick={()=>setResolving(r.id)} className="rounded-xl border px-3 py-1.5 text-xs">Resolver…</button>}
   </div>:null}
   {resolving===r.id&&resolveError?<p role="alert" className="text-xs">{resolveError}</p>:null}
  </li>)}</ul>}
  <div className="flex flex-wrap items-center gap-3 text-sm"><button type="button" disabled={cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2 disabled:opacity-40">Anterior</button><span>Página {cursors.length}</span><button type="button" disabled={!next} onClick={()=>next&&setCursors(v=>[...v,next])} className="rounded-xl border px-3 py-2 disabled:opacity-40">Siguiente</button></div>
 </section>;
}
