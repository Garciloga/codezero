"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useState} from "react";
import {explain,parseReplenishment,rankings,recommendation,summary,type Replenishment} from "../../lib/inventory/replenishment.mjs";
import {fromBaseUnits} from "../../lib/inventory/lots.mjs";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
// This matches the candidate limit in inventory_replenishment.
const productLimit=200;
const tone={action:"border-emerald-600/60",info:"border-sky-600/50",muted:"border-slate-400/50",ok:"border-slate-300/60"};
export function InventoryReplenishment({rpc,organizationId,locationId,scope}:{rpc:InventoryRpc;organizationId:string;locationId:string;scope:InventoryScopeId}){
 const [data,setData]=useState<Replenishment|null>(null);const [error,setError]=useState(false);const [retry,setRetry]=useState(0);const [open,setOpen]=useState<string|null>(null);const [filter,setFilter]=useState<"actions"|"all">("actions");
 useEffect(()=>{let a=true;setData(null);setError(false);Promise.resolve(rpc("inventory_replenishment",{p_org:organizationId,p_location:locationId,p_scope:scope})).then(({data,error})=>{if(error)throw Error();if(a)setData(parseReplenishment(data,scope,locationId))}).catch(()=>{if(a)setError(true)});return()=>{a=false}},[rpc,organizationId,locationId,scope,retry]);
 if(error)return <LocalizedClient><p role="alert" className="text-sm">No se pudo calcular el abastecimiento. <button type="button" className="underline" onClick={()=>setRetry(v=>v+1)}>Reintentar</button></p></LocalizedClient>;
 if(!data)return <LocalizedClient><p role="status" className="text-sm">Calculando abastecimiento…</p></LocalizedClient>;
 const atProductLimit=data.products.length>=productLimit;
 const s=summary(data);const list=data.products.filter(p=>filter==="all"||["transfer_first","purchase","review_excess","low_rotation"].includes(p.recommendation)||p.stockout_risk);
 const tiles:[string,number][]=[["Riesgo de desabasto",s.stockoutRisk],["Transferir antes de comprar",s.transferFirst],["Considerar compra",s.purchase],["Exceso",s.excess],["Baja rotación",s.lowRotation],...(scope==="assets"?[["Garantías por vencer",s.warranties] as [string,number]]:[]),["Transferencias pendientes",s.transfers],["Diferencias de conteo",s.counts],["Posibles inconsistencias",s.inconsistencies]];
 return <LocalizedClient><section aria-label="Abastecimiento inteligente" className="min-w-0 space-y-4">
  <header><h3 className="text-lg font-semibold">Abastecimiento inteligente</h3><p className="text-sm opacity-80">Cálculos con el consumo real de esta ubicación. Nara recomienda y explica; no compra ni mueve inventario.</p></header>
  {atProductLimit?<p role="status" className="text-sm">Vista limitada a {productLimit} productos. Puede haber otros productos elegibles en esta ubicación. Los indicadores de productos y el ranking se calculan con los productos consultados.</p>:null}
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{tiles.map(([l,n])=><div key={l} className="rounded-2xl border border-slate-300/60 p-3 dark:border-slate-700"><p className="text-xs opacity-80">{l}</p><p className="text-xl font-semibold tabular-nums">{n}</p></div>)}</div>
  <div className="flex flex-wrap gap-2">{(["actions","all"] as const).map(f=><button key={f} type="button" aria-pressed={filter===f} onClick={()=>setFilter(f)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{f==="actions"?"Solo recomendaciones" :atProductLimit?"Productos consultados":"Todos los productos"}</button>)}</div>
  {list.length===0?<p className="text-sm">{data.products.length===0?"No hay productos con política, existencias o movimientos en esta ubicación." :atProductLimit?"No hay recomendaciones activas entre los productos consultados.":"No hay recomendaciones activas."}</p>:
  <ul className="grid gap-3 lg:grid-cols-2">{list.map(p=>{const r=recommendation(p);return <li key={p.id} className={"min-w-0 space-y-1 rounded-2xl border p-3 text-sm "+tone[r.tone]}>
   <div className="flex flex-wrap items-start justify-between gap-2"><p className="break-words font-semibold"><span translate="no">{p.name}</span> <span translate="no" className="text-xs opacity-70">{p.sku}</span></p>{p.stockout_risk?<span className="rounded-full border border-red-600/50 px-2 text-xs">Riesgo de desabasto</span>:null}</div>
   <p className="font-medium">{r.title}</p><p>{r.text}</p>
   <p className="text-xs opacity-80">Utilizables {fromBaseUnits(p.usable,p.unit_scale)} <span translate="no">{p.unit}</span> · Físicas {fromBaseUnits(p.physical,p.unit_scale)} · Reservadas {fromBaseUnits(p.reserved,p.unit_scale)}</p>
   <button type="button" className="text-xs underline" aria-expanded={open===p.id} onClick={()=>setOpen(o=>o===p.id?null:p.id)}>{open===p.id?"Ocultar cálculo":"Ver cálculo"}</button>
   {open===p.id?<ul className="list-disc space-y-1 pl-5 text-xs opacity-90">{explain(p).map((t,i)=><li key={i}>{t}</li>)}</ul>:null}
  </li>})}</ul>}
  {rankings(data.products).length?<div className="space-y-2"><h4 className="font-semibold">Productos más consumidos (90 días){atProductLimit?" · productos consultados":""}</h4><p className="text-xs opacity-70">Agrupados por unidad de medida; no se comparan unidades distintas.</p>{rankings(data.products).map(g=><div key={g.unit+g.unitScale} className="rounded-2xl border border-slate-300/60 p-3 text-sm dark:border-slate-700"><p className="text-xs font-semibold">Unidad: <span translate="no">{g.unit}</span></p><ol className="mt-1 list-decimal pl-5">{g.items.map(p=><li key={p.id}><span translate="no">{p.name}</span> · {fromBaseUnits(p.demand_90,p.unit_scale)} <span translate="no">{p.unit}</span></li>)}</ol></div>)}</div>:null}
  {data.warranties_expiring.length?<div><h4 className="font-semibold">Garantías por vencer</h4><ul className="text-sm">{data.warranties_expiring.map(w=><li key={w.id}><span translate="no">{w.name}</span> · <span translate="no">{w.tag}</span> · {w.warranty_until}</li>)}</ul></div>:null}
  {data.transfers_pending.length?<div><h4 className="font-semibold">Transferencias pendientes</h4><ul className="text-sm">{data.transfers_pending.map(t=><li key={t.id}>{t.direction==="inbound"?"Por recibir":"Enviada, sin recepción completa"} · <span translate="no">{t.product}</span> · {fromBaseUnits(t.remaining,t.unit_scale)}</li>)}</ul></div>:null}
  {data.count_differences.length?<div><h4 className="font-semibold">Diferencias de conteo por aprobar</h4><ul className="text-sm">{data.count_differences.map(c=><li key={c.id}><span translate="no">{c.product}</span> · sistema {fromBaseUnits(c.expected,c.unit_scale)} · contado {fromBaseUnits(c.counted,c.unit_scale)}</li>)}</ul></div>:null}
  {data.inconsistencies.length?<div role="alert"><h4 className="font-semibold">Posibles inconsistencias</h4><p className="text-xs">El saldo no coincide con la suma de movimientos o la reserva supera lo físico. Revisa con un conteo; no se corrige automáticamente.</p><ul className="text-sm">{data.inconsistencies.map((x,i)=><li key={i}><span translate="no">{x.product}</span> · saldo {x.physical} · movimientos {x.ledger}</li>)}</ul></div>:null}
  <p className="text-xs opacity-70">Cálculo del {data.local_date}. Sin modelos generativos externos; los datos de tu empresa no se usan para el conocimiento público de Nara.</p>
 </section></LocalizedClient>;
}
