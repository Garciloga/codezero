"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import {createInventoryFlowTransport,type FlowKind,type FlowMode,type FlowRow} from "../../lib/inventory/flow-transport.mjs";
import {buildFlowCommand,type FlowProduct} from "../../lib/inventory/flow-fields.mjs";
import {createInventoryTransport} from "../../lib/inventory/transport.mjs";
import {createLotClient,type InventoryLot} from "../../lib/inventory/lots.mjs";
import type {InventoryRpc,InventoryScopeId,WorkspaceLocation} from "../../lib/inventory/workspace.mjs";
type Props={rpc:InventoryRpc;organizationId:string;scope:InventoryScopeId;location:WorkspaceLocation;locations:WorkspaceLocation[];kind:FlowKind;onBusy:(busy:boolean)=>void};
const labels:Record<FlowMode,string>={dispatch:"Despachar",transfer_receive:"Recibir mercancía",count_open:"Abrir conteo",count_submit:"Enviar conteo",count_approve:"Aprobar conciliación",count_cancel:"Cancelar conteo"};
const states:Record<string,string>={in_transit:"En tránsito",partial:"Recepción parcial",received:"Recibida",open:"Abierto",submitted:"Pendiente de aprobación",approved:"Conciliado",cancelled:"Cancelado"};
const qty=(v:unknown,s:number)=>typeof v==="number"&&Number.isSafeInteger(v)&&Number.isInteger(s)&&s>=0&&s<=6?new Intl.NumberFormat("es-MX",{maximumFractionDigits:6}).format(v/10**s):"—";
const fieldClass="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
function FlowBody({rpc,organizationId,scope,location,locations,kind,onBusy}:Props){
 const adapter=useMemo(()=>createInventoryFlowTransport(rpc,organizationId),[rpc,organizationId]);
 const catalog=useMemo(()=>createInventoryTransport(rpc,organizationId),[rpc,organizationId]);
 const lots=useMemo(()=>createLotClient(rpc,organizationId),[rpc,organizationId]);
 const [rows,setRows]=useState<FlowRow[]>([]);const [cursors,setCursors]=useState<(string|null)[]>([null]);const [next,setNext]=useState<string|null>(null);const [refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(true);const [error,setError]=useState<string|null>(null);const [notice,setNotice]=useState<string|null>(null);
 const [action,setAction]=useState<{mode:FlowMode;row?:FlowRow}|null>(null);const [raw,setRaw]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);
 const [products,setProducts]=useState<FlowProduct[]>([]);const [productBusy,setProductBusy]=useState(false);const [nextProduct,setNextProduct]=useState<string|null>(null);
 const [lotSearch,setLotSearch]=useState("");const [lotList,setLotList]=useState<InventoryLot[]|null>(null);
 const [lotError,setLotError]=useState(false);
 const [lotRetry,setLotRetry]=useState(0);
 const lock=useRef(false);const request=useRef<{fingerprint:string;id:string}|null>(null);
 const cursor=cursors[cursors.length-1];
 useEffect(()=>{let active=true;setRows([]);setNext(null);setLoading(true);setError(null);
 adapter.read(location.id,scope,kind,{after:cursor,limit:50}).then(result=>{if(active){setRows(result.items);setNext(result.nextCursor)}}).catch(()=>{if(active)setError("No se pudo cargar la bandeja.")}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[adapter,location.id,scope,kind,cursor,refresh]);
 const creating=action?.mode==="dispatch"||action?.mode==="count_open";
 async function readProducts(after:string|null){
  const result=await catalog.lookup(location.id,scope,"product",{after,limit:100});
  return {next:result.nextCursor, items:result.items.flatMap(p=>{
   const scale=p.details.unit_scale;
   if(typeof scale!=="number"||!Number.isInteger(scale)||scale<0||scale>6||typeof p.details.tracks_lots!=="boolean")return [];
   return [{id:p.value,label:p.label,unit_scale:scale,tracks_lots:p.details.tracks_lots}];
  })};
 }
 useEffect(()=>{
  let active=true;
  if(!creating)return;
  setProducts([]);setNextProduct(null);setProductBusy(true);
  readProducts(null).then(r=>{if(active){setProducts(r.items);setNextProduct(r.next)}})
   .catch(()=>{if(active)setError("No se pudo cargar el catálogo.")})
   .finally(()=>{if(active)setProductBusy(false)});
  return()=>{active=false};
 },[catalog,location.id,scope,creating]);
 async function loadMoreProducts(){
  setProductBusy(true);
  setError(null);
  try{
   const r=await readProducts(nextProduct);
   setProducts(current=>nextProduct?[...current,...r.items]:r.items);
   setNextProduct(r.next);
  }catch{setError("No se pudo cargar el catálogo.")}finally{setProductBusy(false)}
 }
 const product=products.find(p=>p.id===raw.product);
 useEffect(()=>{
  let active=true;
  setLotList(null);setLotError(false);
  if(!creating||!product?.tracks_lots)return;
  lots.read(location.id,scope,product.id,lotSearch).then(list=>{if(active)setLotList(list)})
   .catch(()=>{if(active)setLotError(true)});
  return()=>{active=false};
 },[lots,location.id,scope,creating,product,lotRetry,lotSearch]);
 const destinations=locations.filter(l=>l.id!==location.id);
 const change=(key:string,value:string)=>setRaw(v=>({...v,[key]:value}));
 function begin(mode:FlowMode,row?:FlowRow){if(lock.current)return;setAction({mode,row});setRaw({});setError(null);setNotice(null)}
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!action||lock.current)return;
 let command:ReturnType<typeof buildFlowCommand>;try{command=buildFlowCommand(action.mode,{locationId:location.id,canOperate:location.can_operate,product,destinationIds:destinations.map(l=>l.id),row:action.row},raw)}catch(e){setError(e instanceof Error?e.message:"Revisa la información.");return}
 lock.current=true;setBusy(true);onBusy(true);setError(null);
 try{const fingerprint=JSON.stringify(command);if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
 const result=await adapter.submit(command.kind,command.fields,request.current.id);if(!result.ok){setError(result.message);return}
 request.current=null;setAction(null);setRaw({});setNotice("Operación confirmada.");setCursors([null]);setRefresh(v=>v+1);
 }catch{setError("No se pudo confirmar. Reintenta con los mismos datos.")}finally{lock.current=false;setBusy(false);onBusy(false)}
 }
 return <LocalizedClient><section className="min-w-0 space-y-4" aria-label={kind==="transfers"?"Transferencias":"Auditorías"}>
 <header><h2 className="text-lg font-semibold">{kind==="transfers"?"Transferencias entre almacenes":"Auditorías de existencias"}</h2><p className="text-sm opacity-80">{kind==="transfers"?"Controla envíos y recepciones parciales.":"Registra conteos físicos y concilia diferencias con autorización independiente."}</p></header>
 {location.can_operate&&!action?<button type="button" onClick={()=>begin(kind==="transfers"?"dispatch":"count_open")} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">{kind==="transfers"?"Nueva transferencia":"Nuevo conteo"}</button>:null}
 {action?<form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-300 p-4 dark:border-slate-700"><h3 className="font-semibold">{labels[action.mode]}</h3>{action.row?<p translate="no" className="text-sm">{action.row.product_name}</p>:null}
 <fieldset disabled={busy||productBusy} className="space-y-3">
 {creating?<><label className="block text-sm">Producto<select required className={fieldClass} value={raw.product??""} onChange={e=>{setLotSearch("");setRaw(v=>({...v,product:e.target.value,lot:""}))}}><option value="">Seleccionar</option>{products.map(p=><option translate="no" key={p.id} value={p.id}>{p.label}</option>)}</select></label>
 {nextProduct||(!products.length&&error)?<button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={loadMoreProducts}>{nextProduct?"Cargar más productos":"Reintentar catálogo"}</button>:null}
 {product?.tracks_lots?<><label className="block text-sm">Buscar lote<input className={fieldClass} maxLength={100} value={lotSearch} onChange={e=>{setLotSearch(e.target.value);change("lot","")}}/></label><label className="block text-sm">Lote<select required className={fieldClass} value={raw.lot??""} onChange={e=>change("lot",e.target.value)}><option value="">{lotError?"Consulta fallida":lotList===null?"Consultando lotes…":lotList.length?"Seleccionar":"Sin lotes registrados"}</option>{(lotList??[]).map(l=><option key={l.id} value={l.id}>{l.lot_code}{l.expired?" · Caducado":""}</option>)}</select></label></>:null}
 {lotError?<button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={()=>setLotRetry(n=>n+1)}>Reintentar lotes</button>:null}</>:null}
 {action.mode==="dispatch"?<label className="block text-sm">Destino<select required className={fieldClass} value={raw.destination??""} onChange={e=>change("destination",e.target.value)}><option value="">Seleccionar</option>{destinations.map(l=><option translate="no" key={l.id} value={l.id}>{l.name}</option>)}</select></label>:null}
 {["dispatch","transfer_receive","count_submit"].includes(action.mode)?<label className="block text-sm">Cantidad<input required inputMode="decimal" className={fieldClass} value={raw.quantity??""} onChange={e=>change("quantity",e.target.value)}/></label>:null}
 {["dispatch","transfer_receive","count_open"].includes(action.mode)?<label className="block text-sm">Motivo<textarea required maxLength={500} className={fieldClass} value={raw.reason??""} onChange={e=>change("reason",e.target.value)}/></label>:null}
 {["count_approve","count_cancel"].includes(action.mode)?<label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={raw.confirm==="true"} onChange={e=>change("confirm",String(e.target.checked))}/>Confirmo esta acción.{action.mode==="count_approve"?" Se ajustarán las existencias si procede.":""}</label>:null}
 </fieldset><div className="flex flex-wrap gap-2"><button type="submit" disabled={busy||productBusy} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Confirmando…":labels[action.mode]}</button><button type="button" disabled={busy} onClick={()=>{setAction(null);setError(null)}} className="rounded-xl border px-3 py-2 text-sm">Volver</button></div></form>:null}
 {error?<p role="alert" className="text-sm">{error}</p>:null}{notice?<p role="status" className="text-sm">{notice}</p>:null}
 {!action?<>{loading?<p role="status">Consultando…</p>:rows.length===0?<p>No hay registros en esta página.</p>:<div className="grid gap-3 md:grid-cols-2">{rows.map(r=><article key={r.id} className="min-w-0 space-y-2 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700"><h3 translate="no" className="break-words font-medium">{r.product_name}</h3><p className="text-sm">{states[r.status]??r.status}</p>
 {kind==="transfers"?<><p className="text-xs">{r.direction==="inbound"?"Entrada":"Salida"} · {r.source_name??"Origen restringido"} → {r.destination_name??"Destino restringido"}</p><p className="text-sm">Enviadas: {qty(r.initial_quantity,r.unit_scale)} · Pendientes: {qty(r.remaining,r.unit_scale)}</p>{r.can_receive?<button type="button" onClick={()=>begin("transfer_receive",r)} className="rounded-xl border px-3 py-2 text-sm">Recibir</button>:null}</>:<><p className="text-sm">Conteo físico: {qty(r.counted_physical,r.unit_scale)}</p>{r.snapshot_physical!=null?<p className="text-sm">Saldo de apertura: {qty(r.snapshot_physical,r.unit_scale)}</p>:null}<div className="flex flex-wrap gap-2">{r.can_submit?<><button type="button" onClick={()=>begin("count_submit",r)} className="rounded-xl border px-3 py-2 text-sm">Registrar conteo</button><button type="button" onClick={()=>begin("count_cancel",r)} className="rounded-xl border px-3 py-2 text-sm">Cancelar</button></>:null}{r.can_approve?<button type="button" onClick={()=>begin("count_approve",r)} className="rounded-xl border px-3 py-2 text-sm">Aprobar</button>:null}</div></>}
 </article>)}</div>}<div className="flex flex-wrap gap-2 text-sm"><button type="button" disabled={loading||cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2">Anterior</button><button type="button" disabled={loading||!next} onClick={()=>next&&setCursors(v=>[...v,next])} className="rounded-xl border px-3 py-2">Siguiente</button><button type="button" disabled={loading} onClick={()=>setRefresh(v=>v+1)} className="rounded-xl border px-3 py-2">Actualizar</button></div></>:null}
 </section></LocalizedClient>;
}
export function InventoryFlowPanel(props:Props){return <FlowBody key={[props.organizationId,props.scope,props.location.id,props.kind].join(":")} {...props}/>}
