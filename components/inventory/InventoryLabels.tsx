"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useState} from "react";
import {encodeQr,qrSvgPath} from "../../lib/inventory/qr.mjs";
import {createAssetLabel} from "../../lib/inventory/asset-label.mjs";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
type Row={id:string;name:string;code:string;payload:string};
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
// Keep each module on a whole number of CSS pixels in previews and print layout.
const moduleAlignedSize=(minimum:number,modules:number)=>Math.ceil(minimum/modules)*modules;
function svg(payload:string,px:number){const {d,size}=qrSvgPath(encodeQr(payload));const width=moduleAlignedSize(px,size);return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${width}" height="${width}" shape-rendering="crispEdges" role="img" aria-label="Código QR"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`}
export function QrImage({payload,size=112,label}:{payload:string;size?:number;label:string}){
 const {d,size:s}=qrSvgPath(encodeQr(payload));
 const width=moduleAlignedSize(size,s);
 return <LocalizedClient><svg viewBox={`0 0 ${s} ${s}`} width={width} height={width} shapeRendering="crispEdges" role="img" aria-label={label} className="shrink-0 rounded bg-white"><rect width={s} height={s} fill="#fff"/><path d={d} fill="#000"/></svg></LocalizedClient>;
}
export function InventoryLabels({rpc,organizationId,locationId,scope}:{rpc:InventoryRpc;organizationId:string;locationId:string;scope:InventoryScopeId}){
 const kind=scope==="assets"?"assets":"stock";
 const [draft,setDraft]=useState("");const [term,setTerm]=useState("");const [rows,setRows]=useState<Row[]|null>(null);const [error,setError]=useState(false);const [selected,setSelected]=useState<Set<string>>(new Set());const [retry,setRetry]=useState(0);
 useEffect(()=>{let a=true;setRows(null);setError(false);
  Promise.resolve(rpc("inventory_register_read",{p_org:organizationId,p_location:locationId,p_scope:scope,p_kind:kind,p_after:null,p_limit:50,p_search:term})).then(({data,error})=>{if(error||!Array.isArray(data))throw Error();
   const out:Row[]=(data as Record<string,unknown>[]).filter(r=>typeof r.id==="string"&&typeof r.name==="string").map(r=>kind==="assets"?{id:r.id as string,name:r.name as string,code:String(r.tag??""),payload:createAssetLabel(organizationId,r.id as string)}:{id:r.id as string,name:r.name as string,code:String(r.sku??""),payload:typeof r.barcode==="string"&&r.barcode?r.barcode:String(r.sku??"")}).filter(r=>r.payload);
   if(a){setRows(out);setSelected(new Set())}}).catch(()=>{if(a)setError(true)});return()=>{a=false}},[rpc,organizationId,locationId,scope,kind,term,retry]);
 function print(){
  const chosen=(rows??[]).filter(r=>selected.has(r.id));if(!chosen.length)return;
  const w=window.open("","_blank","width=900,height=700");if(!w)return;
  const cells=chosen.map(r=>`<div class="l">${svg(r.payload,120)}<div><b>${esc(r.code)}</b><br>${esc(r.name)}</div></div>`).join("");
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas de inventario</title><style>body{font:11px system-ui,sans-serif;margin:8mm}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(62mm,1fr));gap:4mm}.l{display:flex;gap:3mm;align-items:center;border:1px dashed #999;padding:3mm;break-inside:avoid}b{font-size:12px}@media print{.l{border-color:#ccc}}</style></head><body><div class="g">${cells}</div><script>window.onload=()=>window.print()</script></body></html>`);
  w.document.close();
 }
 const all=rows&&rows.length>0&&rows.every(r=>selected.has(r.id));
 return <LocalizedClient><section aria-label="Etiquetas" className="min-w-0 space-y-4">
  <header><h2 className="text-lg font-semibold">Etiquetas</h2><p className="text-sm opacity-80">{kind==="assets"?"El QR contiene solo un identificador de Garciloga: no incluye nombres ni datos personales y no da acceso sin iniciar sesión.":"El QR contiene el código de barras o el SKU del producto."} Se genera en tu dispositivo, sin servicios externos.</p></header>
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setTerm(draft.trim())}}><input aria-label="Buscar para etiquetas" maxLength={100} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={kind==="assets"?"Código, nombre o serie":"SKU, nombre o código de barras"} className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"/><button type="submit" className="rounded-xl border px-3 py-2 text-sm">Buscar</button></form>
  {error?<p role="alert">No se pudieron cargar los registros. <button type="button" className="underline" onClick={()=>setRetry(v=>v+1)}>Reintentar</button></p>:rows===null?<p role="status">Consultando…</p>:rows.length===0?<p className="text-sm">No hay registros para etiquetar.</p>:<>
   <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!all} onChange={()=>setSelected(all?new Set():new Set(rows.map(r=>r.id)))}/>Seleccionar todos ({rows.length})</label>
    <button type="button" disabled={selected.size===0} onClick={print} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Imprimir etiquetas ({selected.size})</button></div>
   <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map(r=><li key={r.id}><label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-2xl border border-slate-300/60 p-3 dark:border-slate-700"><input type="checkbox" checked={selected.has(r.id)} onChange={()=>setSelected(s=>{const n=new Set(s);if(n.has(r.id))n.delete(r.id);else n.add(r.id);return n})}/><QrImage payload={r.payload} size={72} label={`QR de ${r.code}`}/><span className="min-w-0"><span translate="no" className="block break-words text-sm font-semibold">{r.code}</span><span translate="no" className="block break-words text-xs opacity-80">{r.name}</span></span></label></li>)}</ul>
   <p className="text-xs opacity-70">Se muestran hasta 50 registros; usa la búsqueda para elegir otros.</p></>}
 </section></LocalizedClient>;
}
