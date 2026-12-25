"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useState} from "react";
import {InventoryMovementHistory} from "./InventoryMovementHistory";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
type Row=Record<string,unknown>&{id:string;name:string;status:string};
type Props={rpc:InventoryRpc;organizationId:string;locationId:string;scope:InventoryScopeId;kind:"assets"|"stock";onManageAsset?:(id:string)=>void;onOpenAsset?:(id:string)=>void;initialSearch?:string};
const statuses:Record<string,string>={stored:"En resguardo",assigned:"Asignado",loaned:"Prestado",retired:"Dado de baja",new:"Nuevo",good:"Bueno",fair:"Regular",damaged:"Dañado",lost:"Extraviado",maintenance:"Mantenimiento",unconfigured:"Sin política",out_of_stock:"Agotado",low_stock:"Stock bajo",excess_stock:"Excedente",normal:"Normal"};
const display=(v:unknown)=>typeof v==="string"&&v?v:"—";
const statusLabel=(v:unknown)=>typeof v==="string"?statuses[v]??"—":"—";
const qty=(v:unknown,s:unknown)=>{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0||typeof s!=="number"||!Number.isInteger(s)||s<0||s>6)return "—";return new Intl.NumberFormat("es-MX",{maximumFractionDigits:6}).format(v/10**s)};
function readRows(value:unknown,kind:Props["kind"]):Row[]{
 if(!Array.isArray(value)||value.length>50)throw Error("Respuesta inválida");
 const seen=new Set<string>();
 return value.map(r=>{
  if(!r||typeof r.id!=="string"||seen.has(r.id)||typeof r.name!=="string"||typeof r.status!=="string")throw Error("Registro inválido");
  if(kind==="assets"&&(!["stored","assigned","loaned","retired"].includes(r.status)||typeof r.tag!=="string"))throw Error("Activo inválido");
  if(kind==="stock"&&(!["unconfigured","out_of_stock","low_stock","excess_stock","normal"].includes(r.status)||typeof r.sku!=="string"||![r.physical,r.reserved,r.available].every(n=>Number.isSafeInteger(n)&&n>=0)||r.physical-r.reserved!==r.available||!Number.isInteger(r.unit_scale)||r.unit_scale<0||r.unit_scale>6))throw Error("Existencias inválidas");
  seen.add(r.id);return r as Row;
 });
}
function InventoryRegisterBody({rpc,organizationId,locationId,scope,kind,onManageAsset,onOpenAsset,initialSearch=""}:Props){
 const [draft,setDraft]=useState(initialSearch);const [term,setTerm]=useState(initialSearch);const [cursors,setCursors]=useState<(string|null)[]>([null]);const [rows,setRows]=useState<Row[]>([]);const [busy,setBusy]=useState(true);const [error,setError]=useState(false);const [retry,setRetry]=useState(0);
 const [history,setHistory]=useState<Row|null>(null);
 const cursor=cursors[cursors.length-1];
 useEffect(()=>{let active=true;setBusy(true);setError(false);setRows([]);
  Promise.resolve(rpc("inventory_register_read",{p_org:organizationId,p_location:locationId,p_scope:scope,p_kind:kind,p_after:cursor,p_limit:50,p_search:term})).then(({data,error})=>{if(error)throw Error("Consulta rechazada");return readRows(data,kind)}).then(next=>{if(active)setRows(next)}).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setBusy(false)});
  return()=>{active=false};
 },[rpc,organizationId,locationId,scope,kind,cursor,term,retry]);
 if(history)return <InventoryMovementHistory rpc={rpc} organizationId={organizationId} locationId={locationId} scope={scope} product={history} onClose={()=>setHistory(null)}/>;
 return <LocalizedClient><section className="min-w-0 space-y-4" aria-label={kind==="assets"?"Registro de activos":"Existencias"}>
  <header><h2 className="text-lg font-semibold">{kind==="assets"?"Registro de activos":"Existencias por producto"}</h2><p className="text-sm opacity-80">{kind==="assets"?"Consulta la custodia, serie y condición de los equipos.":"Cantidades físicas menos reservas; pueden incluir lotes vencidos. Consulta Nara Intelligence para revisar caducidades."}</p></header>
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setCursors([null]);setTerm(draft.trim());setRetry(v=>v+1)}}>
   <input aria-label="Buscar registros" maxLength={100} placeholder={kind==="assets"?"Código, nombre o serie":"SKU, nombre o código de barras"} value={draft} onChange={e=>setDraft(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"/>
   <button type="submit" className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Buscar</button>
  </form>
  {busy?<p role="status">Consultando registros…</p>:error?<div role="alert">No se pudieron cargar los registros. <button type="button" onClick={()=>setRetry(v=>v+1)} className="underline">Reintentar</button></div>:rows.length===0?<p>No se encontraron registros.</p>:<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(r=><article key={r.id} className="min-w-0 rounded-2xl border border-slate-300/60 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-900/50">
   <p className="break-words text-xs opacity-70">{display(kind==="assets"?r.tag:r.sku)}</p><h3 translate="no" className="break-words font-semibold">{r.name}</h3><p className="mt-1 text-sm">{statusLabel(r.status)}</p>
   {kind==="assets"?<dl className="mt-3 space-y-1 text-sm"><div>Serie: <span translate="no">{display(r.serial)}</span></div><div>Responsable: <span translate="no">{display(r.custodian_name)}</span></div><div>Condición: {statusLabel(r.condition)}</div><div>Accesorios visibles: {display(String(r.accessory_count??0))}</div></dl>:<dl className="mt-3 grid grid-cols-3 gap-2 text-sm">{[["Físicas",r.physical],["Reservadas",r.reserved],["Disponibles",r.available]].map(([label,n])=><div key={String(label)}><dt className="text-xs opacity-70">{String(label)}</dt><dd className="font-semibold tabular-nums">{qty(n,r.unit_scale)}</dd></div>)}</dl>}
   {kind==="assets"&&onOpenAsset?<button type="button" className="mt-3 mr-2 rounded-xl border px-3 py-2 text-sm font-medium" onClick={()=>onOpenAsset(r.id)}>Ver ficha</button>:null}{kind==="assets"&&onManageAsset&&r.status!=="retired"?<button type="button" className="mt-3 rounded-xl border border-emerald-600 px-3 py-2 text-sm font-medium" onClick={()=>onManageAsset(r.id)}>Gestionar custodia</button>:null}
   {kind==="stock"?<button type="button" className="mt-3 rounded-xl border px-3 py-2 text-sm" onClick={()=>setHistory(r)}>Historial de movimientos</button>:null}
  </article>)}</div>}
  <div className="flex flex-wrap items-center gap-3 text-sm"><button type="button" disabled={busy||cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2 disabled:opacity-40">Anterior</button><span>Página {cursors.length}</span><button type="button" disabled={busy||error||rows.length!==50} onClick={()=>setCursors(v=>[...v,rows[rows.length-1].id])} className="rounded-xl border px-3 py-2 disabled:opacity-40">Siguiente</button></div>
 </section></LocalizedClient>;
}
export function InventoryRegister(props:Props){return <InventoryRegisterBody key={[props.organizationId,props.locationId,props.scope,props.kind,props.initialSearch??""].join(":")} {...props}/>}
