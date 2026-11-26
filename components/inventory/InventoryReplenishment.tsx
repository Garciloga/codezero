"use client";
import {useEffect,useRef,useState} from "react";
import {appendPage,explain,rankings,recommendation,summary,type ReplenishmentPageState} from "../../lib/inventory/replenishment.mjs";
import {fromBaseUnits} from "../../lib/inventory/lots.mjs";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
const tone={action:"border-emerald-600/60",info:"border-sky-600/50",muted:"border-slate-400/50",ok:"border-slate-300/60"};
const PAGE_LIMIT=100;
function classifyError(e:unknown):"denied"|"stale"|"load"{
 const m=e instanceof Error?e.message:"";
 if(/42501|access denied|denied/i.test(m))return "denied";
 if(/^REPLENISHMENT_(RESTART|COVERAGE|PRODUCT|CURSOR)/.test(m))return "stale";
 return "load";
}
export function InventoryReplenishment({rpc,organizationId,locationId,scope}:{rpc:InventoryRpc;organizationId:string;locationId:string;scope:InventoryScopeId}){
 const [state,setState]=useState<ReplenishmentPageState|null>(null);const [loadError,setLoadError]=useState<"load"|"denied"|null>(null);const [stale,setStale]=useState(false);const [loadingMore,setLoadingMore]=useState(false);const [failedCursor,setFailedCursor]=useState<string|null>(null);const [open,setOpen]=useState<string|null>(null);const [filter,setFilter]=useState<"actions"|"all">("actions");const [reloadToken,setReloadToken]=useState(0);const requestId=useRef(0);
 const ctx={organizationId,locationId,scope};
 async function fetchPage(after:string|null,current:ReplenishmentPageState|null,request:number){
  const res=await rpc("inventory_replenishment_page",{p_org:organizationId,p_location:locationId,p_scope:scope,p_after:after,p_limit:PAGE_LIMIT});
  if(res?.error){const code=(res.error as {code?:unknown})?.code;const msg=(res.error as {message?:unknown})?.message;const text=String(code??"")+" "+String(msg??"");if(/42501/i.test(text)||/access denied/i.test(text))throw new Error("denied:42501");throw new Error("load");}
  const next=appendPage(current,res.data,ctx,PAGE_LIMIT);
  if(request!==requestId.current)return null;
  return next;
 }
 async function loadFirst(request:number){
  setLoadError(null);setStale(false);setFailedCursor(null);
  try{const next=await fetchPage(null,null,request);if(next)setState(next);}catch(e){if(request!==requestId.current)return;const kind=classifyError(e);if(kind==="denied"){setState(null);setLoadError("denied");}else if(kind==="stale"){setStale(true);}else{setLoadError("load");}}
 }
 async function loadMore(){
  if(!state||state.complete||loadingMore)return;
  setLoadingMore(true);setLoadError(null);
  const request=requestId.current;
  try{const next=await fetchPage(state.nextCursor,state,request);if(next){setState(next);setFailedCursor(null);}}catch(e){if(request!==requestId.current)return;const kind=classifyError(e);if(kind==="denied"){setState(null);setLoadError("denied");}else if(kind==="stale"){setStale(true);}else{setFailedCursor(state.nextCursor);setLoadError("load");}}
  finally{if(request===requestId.current)setLoadingMore(false);}
 }
 useEffect(()=>{const request=++requestId.current;setState(null);loadFirst(request);return()=>{requestId.current++;}},[rpc,organizationId,locationId,scope,reloadToken]);
 function reloadAll(){setState(null);setStale(false);setLoadError(null);setFailedCursor(null);setReloadToken(v=>v+1);}
 if(loadError==="denied")return <p role="alert" className="text-sm">No tienes acceso al abastecimiento de esta ubicación.</p>;
 if(stale)return <p role="alert" className="text-sm">Datos actualizados; vuelve a cargar. <button type="button" className="underline" onClick={reloadAll}>Volver a cargar</button></p>;
 if(loadError==="load"&&!state)return <p role="alert" className="text-sm">No se pudo calcular el abastecimiento. <button type="button" className="underline" onClick={reloadAll}>Reintentar</button></p>;
 if(!state)return <p role="status" className="text-sm">Calculando abastecimiento…</p>;
 const s=summary(state);const list=state.products.filter(p=>filter==="all"||["transfer_first","purchase","review_excess","low_rotation"].includes(p.recommendation)||p.stockout_risk);
 const tiles:[string,number][]=[["Riesgo de desabasto",s.stockoutRisk],["Transferir antes de comprar",s.transferFirst],["Considerar compra",s.purchase],["Exceso",s.excess],["Baja rotación",s.lowRotation],...(scope==="assets"&&state.warrantyAlertDays!==null?[["Garantías por vencer ("+state.warrantyAlertDays+" días)",s.warranties] as [string,number]]:[]),["Transferencias pendientes",s.transfers],["Diferencias de conteo",s.counts],["Posibles inconsistencias",s.inconsistencies]];
 return <section aria-label="Abastecimiento inteligente" className="min-w-0 space-y-4">
  <header><h3 className="text-lg font-semibold">Abastecimiento inteligente</h3><p className="text-sm opacity-80">Cálculos con el consumo real de esta ubicación. Nara recomienda y explica; no compra ni mueve inventario.</p>
  <p className="text-sm" role="status">Mostrando {state.products.length} de {state.total} productos elegibles{state.complete?" · Cobertura completa":" · Cobertura parcial"}</p>
  {!state.complete?<p className="text-xs opacity-70">Las cifras y el ranking corresponden a los productos cargados hasta ahora; no son globales hasta completar la lectura. Los datos pueden cambiar entre consultas; no se promete una instantánea.</p>:null}</header>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{tiles.map(([l,n])=><div key={l} className="rounded-2xl border border-slate-300/60 p-3 dark:border-slate-700"><p className="text-xs opacity-80">{l}</p><p className="text-xl font-semibold tabular-nums">{n}</p></div>)}</div>
  <div className="flex flex-wrap gap-2">{(["actions","all"] as const).map(f=><button key={f} type="button" aria-pressed={filter===f} onClick={()=>setFilter(f)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{f==="actions"?"Solo recomendaciones":"Todos los productos"}</button>)}</div>
  {list.length===0?<p className="text-sm">{state.complete?(state.products.length===0?"No hay productos con política, existencias o movimientos en esta ubicación.":"No hay recomendaciones activas."):"Aún no hay recomendaciones entre los productos cargados. Pulsa «Cargar más productos» para completar la cobertura."}</p>:
  <ul className="grid gap-3 lg:grid-cols-2">{list.map(p=>{const r=recommendation(p);return <li key={p.id} className={"min-w-0 space-y-1 rounded-2xl border p-3 text-sm "+tone[r.tone]}>
   <div className="flex flex-wrap items-start justify-between gap-2"><p className="break-words font-semibold">{p.name} <span className="text-xs opacity-70">{p.sku}</span></p>{p.stockout_risk?<span className="rounded-full border border-red-600/50 px-2 text-xs">Riesgo de desabasto</span>:null}</div>
   <p className="font-medium">{r.title}</p><p>{r.text}</p>
   <p className="text-xs opacity-80">Utilizables {fromBaseUnits(p.usable,p.unit_scale)} {p.unit} · Físicas {fromBaseUnits(p.physical,p.unit_scale)} · Reservadas {fromBaseUnits(p.reserved,p.unit_scale)}</p>
   <button type="button" className="text-xs underline" aria-expanded={open===p.id} onClick={()=>setOpen(o=>o===p.id?null:p.id)}>{open===p.id?"Ocultar cálculo":"Ver cálculo"}</button>
   {open===p.id?<ul className="list-disc space-y-1 pl-5 text-xs opacity-90">{explain(p).map((t,i)=><li key={i}>{t}</li>)}</ul>:null}
  </li>})}</ul>}
  {!state.complete?<button type="button" className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700" disabled={loadingMore} onClick={loadMore}>{loadingMore?"Cargando…":"Cargar más productos"}</button>:null}
  {loadError==="load"&&state?<p role="alert" className="text-sm">No se pudo cargar la siguiente página; los productos ya cargados se conservan. <button type="button" className="underline" onClick={loadMore}>Reintentar</button></p>:null}
  {rankings(state.products).length?<div className="space-y-2"><h4 className="font-semibold">Productos más consumidos (90 días){state.complete?"":" (parcial)"}</h4><p className="text-xs opacity-70">Agrupados por unidad de medida; no se comparan unidades distintas.{state.complete?"":" Ranking parcial: solo incluye los productos cargados hasta ahora."}</p>{rankings(state.products).map(g=><div key={g.unit+g.unitScale} className="rounded-2xl border border-slate-300/60 p-3 text-sm dark:border-slate-700"><p className="text-xs font-semibold">Unidad: {g.unit}</p><ol className="mt-1 list-decimal pl-5">{g.items.map(p=><li key={p.id}>{p.name} · {fromBaseUnits(p.demand_90,p.unit_scale)} {p.unit}</li>)}</ol></div>)}</div>:null}
  {state.warranties_expiring.length?<div><h4 className="font-semibold">Garantías por vencer</h4><ul className="text-sm">{state.warranties_expiring.map(w=><li key={w.id}>{w.name} · {w.tag} · {w.warranty_until}</li>)}</ul></div>:null}
  {state.transfers_pending.length?<div><h4 className="font-semibold">Transferencias pendientes</h4><ul className="text-sm">{state.transfers_pending.map(t=><li key={t.id}>{t.direction==="inbound"?"Por recibir":"Enviada, sin recepción completa"} · {t.product} · {fromBaseUnits(t.remaining,t.unit_scale)}</li>)}</ul></div>:null}
  {state.count_differences.length?<div><h4 className="font-semibold">Diferencias de conteo por aprobar</h4><ul className="text-sm">{state.count_differences.map(c=><li key={c.id}>{c.product} · sistema {fromBaseUnits(c.expected,c.unit_scale)} · contado {fromBaseUnits(c.counted,c.unit_scale)}</li>)}</ul></div>:null}
  {state.inconsistencies.length?<div role="alert"><h4 className="font-semibold">Posibles inconsistencias</h4><p className="text-xs">El saldo no coincide con la suma de movimientos o la reserva supera lo físico. Revisa con un conteo; no se corrige automáticamente.</p><ul className="text-sm">{state.inconsistencies.map((x,i)=><li key={i}>{x.product} · saldo {x.physical} · movimientos {x.ledger}</li>)}</ul></div>:null}
  <p className="text-xs opacity-70">Cálculo del {state.localDate} · Última consulta {state.latestAsOf}. Sin modelos generativos externos; los datos de tu empresa no se usan para el conocimiento público de Nara.</p>
 </section>;
}
