"use client";
import styles from "./inventory.module.css";
import {useEffect,useMemo,useRef,useState} from "react";
import {buildOrder,createPurchasing,moneyToMinor,roundToTerms,type PurchaseLineDraft,type PurchaseOrder,type PurchaseProduct} from "../../lib/inventory/purchasing.mjs";
import {createLotClient,fromBaseUnits,toBaseUnits,type InventoryLot} from "../../lib/inventory/lots.mjs";
import {createInventoryTransport} from "../../lib/inventory/transport.mjs";
import type {InventoryRpc,InventoryScopeId,WorkspaceLocation} from "../../lib/inventory/workspace.mjs";
type Choice={value:string;label:string};
type Props={rpc:InventoryRpc;organizationId:string;scope:InventoryScopeId;location:WorkspaceLocation;products:readonly PurchaseProduct[];suppliers:readonly Choice[];canSetup:boolean;onBusy:(b:boolean)=>void};
const statusLabel:Record<string,string>={draft:"Borrador",submitted:"En revisión",approved:"Autorizada",partial:"Recepción parcial",received:"Recibida",cancelled:"Cancelada"};
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
const btn="rounded-xl border px-3 py-2 text-sm font-medium disabled:opacity-50";
const primary="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
function useRequest(){const r=useRef<{fp:string;id:string}|null>(null);return {id:(payload:unknown)=>{const fp=JSON.stringify(payload);if(r.current?.fp!==fp)r.current={fp,id:crypto.randomUUID()};return r.current.id},clear:()=>{r.current=null}}}
const money=(minor:number|null,currency:string)=>minor===null?"—":new Intl.NumberFormat("es-MX",{style:"currency",currency}).format(minor/100);
function NewOrder({purchasing,location,products,suppliers,onCreated,onBusy}:{purchasing:ReturnType<typeof createPurchasing>;location:WorkspaceLocation;products:readonly PurchaseProduct[];suppliers:readonly Choice[];onCreated:(id:string)=>void;onBusy:(b:boolean)=>void}){
 const [supplier,setSupplier]=useState("");const [currency,setCurrency]=useState("MXN");const [expected,setExpected]=useState("");
 const [lines,setLines]=useState<PurchaseLineDraft[]>([{product_id:"",quantity:"",unit_cost:""}]);
 const [busy,setBusy]=useState(false);const [error,setError]=useState<string|null>(null);const req=useRequest();
 const setLine=(i:number,k:keyof PurchaseLineDraft,v:string)=>setLines(ls=>ls.map((l,j)=>j===i?{...l,[k]:v}:l));
 async function save(){
  setError(null);let fields;try{fields=buildOrder({supplier_id:supplier,location_id:location.id,currency,expected_on:expected||undefined,lines},products)}catch(e){setError(e instanceof Error?e.message:"Revisa la orden.");return}
  setBusy(true);onBusy(true);try{const r=await purchasing.create(fields,req.id(fields));if(r.ok){req.clear();onCreated(r.orderId)}else setError(r.message)}finally{setBusy(false);onBusy(false)}
 }
 return <section aria-label="Nueva orden de compra" className="min-w-0 space-y-3 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
  <h3 className="text-lg font-semibold">Nueva orden de compra</h3>
  <p className="text-xs opacity-80">Se guarda como borrador. Garciloga no envía la orden al proveedor ni realiza pagos.</p>
  <fieldset disabled={busy} className="grid gap-3 md:grid-cols-3">
   <label className="text-sm">Proveedor *<select className={field} value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Seleccionar</option>{suppliers.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
   <label className="text-sm">Moneda *<select className={field} value={currency} onChange={e=>setCurrency(e.target.value)}>{["MXN","USD","EUR"].map(c=><option key={c}>{c}</option>)}</select></label>
   <label className="text-sm">Entrega esperada<input type="date" className={field} value={expected} onChange={e=>setExpected(e.target.value)}/></label>
  </fieldset>
  <fieldset disabled={busy} className="space-y-2"><legend className="text-sm font-medium">Partidas</legend>
   {lines.map((l,i)=>{const p=products.find(x=>x.value===l.product_id);return <div key={i} className="grid gap-2 rounded-xl border border-slate-300/60 p-2 sm:grid-cols-[2fr_1fr_1fr_auto] dark:border-slate-700">
    <label className="text-xs">Producto<select className={field} value={l.product_id} onChange={e=>setLine(i,"product_id",e.target.value)}><option value="">Seleccionar</option>{products.map(x=><option key={x.value} value={x.value} disabled={lines.some((o,j)=>j!==i&&o.product_id===x.value)}>{x.label}</option>)}</select></label>
    <label className="text-xs">Cantidad{p?` (${p.unitScale?`hasta ${p.unitScale} decimales`:"entera"})`:""}<input inputMode="decimal" className={field} value={l.quantity} onChange={e=>setLine(i,"quantity",e.target.value)}/></label>
    <label className="text-xs">Costo unitario ({currency})<input inputMode="decimal" className={field} value={l.unit_cost} onChange={e=>setLine(i,"unit_cost",e.target.value)}/></label>
    <button type="button" className={btn+" self-end"} disabled={lines.length===1} onClick={()=>setLines(ls=>ls.filter((_,j)=>j!==i))} aria-label={`Quitar partida ${i+1}`}>Quitar</button>
   </div>})}
   <button type="button" className={btn} disabled={lines.length>=50} onClick={()=>setLines(ls=>[...ls,{product_id:"",quantity:"",unit_cost:""}])}>Agregar producto</button>
  </fieldset>
  {error?<p role="alert" className="text-sm">{error}</p>:null}
  <button type="button" disabled={busy} onClick={save} className={primary}>{busy?"Guardando…":"Guardar borrador"}</button>
 </section>;
}
function OrderDetail({purchasing,lots,orderId,location,products,receivingOnly,onChanged,onBusy}:{purchasing:ReturnType<typeof createPurchasing>;lots:ReturnType<typeof createLotClient>;orderId:string;location:WorkspaceLocation;products:readonly PurchaseProduct[];receivingOnly:boolean;onChanged:()=>void;onBusy:(b:boolean)=>void}){
 const [order,setOrder]=useState<PurchaseOrder|null>(null);const [error,setError]=useState<string|null>(null);const [reload,setReload]=useState(0);
 const [busy,setBusy]=useState(false);const [notice,setNotice]=useState<{ok:boolean;message:string}|null>(null);const req=useRequest();
 const [edit,setEdit]=useState({product_id:"",quantity:"",unit_cost:""});
 const [receive,setReceive]=useState<{line:string;quantity:string;delivery:string;lot:string}>({line:"",quantity:"",delivery:"",lot:""});const [lotSearch,setLotSearch]=useState("");const [lotList,setLotList]=useState<InventoryLot[]|null>(null);
 const [receipts,setReceipts]=useState<PurchaseOrder["receipts"]|null>(null);const [receiptTotal,setReceiptTotal]=useState(0);const [receiptNext,setReceiptNext]=useState<string|null>(null);const [receiptsLoadingMore,setReceiptsLoadingMore]=useState(false);const [receiptsMoreError,setReceiptsMoreError]=useState<string|null>(null);
 useEffect(()=>{let a=true;setError(null);purchasing.read(orderId).then(o=>{if(a){setOrder(o);setReceipts(o.receipts);setReceiptTotal(o.receipt_total??o.receipts.length);setReceiptNext(o.receipts_next_cursor??null);setReceiptsMoreError(null)}}).catch(e=>{if(a)setError(e instanceof Error?e.message:"No se pudo consultar la orden.")});return()=>{a=false}},[purchasing,orderId,reload]);
 async function loadMoreReceipts(){
  if(!order||!receiptNext||receiptsLoadingMore)return;setReceiptsLoadingMore(true);setReceiptsMoreError(null);
  try{const page=await purchasing.readReceipts(order.id,receiptNext,50);setReceipts(prev=>(prev??[]).concat(page.items));setReceiptTotal(page.total);setReceiptNext(page.nextCursor)}
  catch(e){setReceiptsMoreError(e instanceof Error?e.message:"No se pudo cargar más historial de recepciones.")}
  finally{setReceiptsLoadingMore(false)}
 }
 const line=order?.lines.find(l=>l.id===receive.line);
 useEffect(()=>{let a=true;setLotList(null);if(!line?.tracks_lots||!order)return;lots.read(location.id,order.scope,line.product_id,lotSearch).then(x=>{if(a)setLotList(x)}).catch(()=>{if(a)setLotList([])});return()=>{a=false}},[lots,location.id,order,line,lotSearch]);
 async function run(label:string,action:()=>Promise<{ok:boolean;message?:string}>){setBusy(true);onBusy(true);setNotice(null);try{const r=await action();if(r.ok){req.clear();setNotice({ok:true,message:label+": confirmado por el servidor."});setReload(v=>v+1);onChanged()}else setNotice({ok:false,message:r.message??"No se pudo confirmar."})}finally{setBusy(false);onBusy(false)}}
 if(error)return <p role="alert">{error} <button type="button" className="underline" onClick={()=>setReload(v=>v+1)}>Reintentar</button></p>;
 if(!order)return <p role="status">Consultando orden…</p>;
 const stage=(kind:"purchase_submit"|"purchase_approve"|"purchase_cancel",label:string)=>run(label,()=>{const f={order_id:order.id};return purchasing.stage(kind,f,req.id([kind,f]))});
 function saveLine(remove?:string){
  const p=products.find(x=>x.value===edit.product_id);if(!remove&&!p){setNotice({ok:false,message:"Selecciona un producto."});return}
  let fields:Record<string,unknown>;
  try{fields=remove?{order_id:order!.id,product_id:remove,quantity:0}:{order_id:order!.id,product_id:p!.value,quantity:toBaseUnits(edit.quantity,p!.unitScale),...(moneyToMinor(edit.unit_cost)!==null?{unit_cost_minor:moneyToMinor(edit.unit_cost)}:{})}}catch(e){setNotice({ok:false,message:e instanceof Error?e.message:"Revisa la partida."});return}
  run(remove?"Partida quitada":"Partida guardada",async()=>{const r=await purchasing.setLine(fields,req.id(fields));if(r.ok)setEdit({product_id:"",quantity:"",unit_cost:""});return r});
 }
 function saveReceipt(){
  if(!line){setNotice({ok:false,message:"Selecciona la partida a recibir."});return}
  let qty:number;try{qty=toBaseUnits(receive.quantity,line.unit_scale)}catch(e){setNotice({ok:false,message:e instanceof Error?e.message:"Cantidad inválida."});return}
  if(qty>line.ordered-line.received){setNotice({ok:false,message:"La cantidad supera lo pendiente de recibir."});return}
  if(line.tracks_lots&&!receive.lot){setNotice({ok:false,message:"Selecciona el lote recibido o regístralo en «Registrar movimiento»."});return}
  if(!receive.delivery.trim()){setNotice({ok:false,message:"Escribe la referencia de entrega (remisión o factura)."});return}
  const f={order_id:order!.id,line_id:line.id,quantity:qty,delivery_reference:receive.delivery.trim(),...(receive.lot?{lot_id:receive.lot}:{})};
  run("Recepción",async()=>{const r=await purchasing.stage("purchase_receive",f,req.id(f));if(r.ok)setReceive({line:"",quantity:"",delivery:"",lot:""});return r});
 }
 const metadata=[
  !receivingOnly? `Moneda ${order.currency}` : null,
  order.expected_on? `Entrega esperada ${order.expected_on}` : null,
  order.supplier.lead_days!==null? `Tiempo de entrega ${order.supplier.lead_days} días` : null,
  !receivingOnly&&order.supplier.payment_terms? `Condiciones: ${order.supplier.payment_terms}` : null,
 ].filter(Boolean);
 const total=!receivingOnly&&order.lines.every(l=>l.unit_cost_minor!==null)?order.lines.reduce((s,l)=>s+(l.unit_cost_minor??0)*l.ordered/10**l.unit_scale,0):null;
 return <section aria-label="Detalle de la orden" className="min-w-0 space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
  <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="break-words text-lg font-semibold">{order.supplier.name}</h3><p className="text-sm">{statusLabel[order.status]??order.status} · Solicitó {order.requested_by}{order.approved_by?` · Autorizó ${order.approved_by}`:""}</p>
   {metadata.length>0?<p className="text-xs opacity-80">{metadata.join(" · ")}</p>:null}</div>
   <div className="flex flex-wrap gap-2">{!receivingOnly&&order.can_submit?<button type="button" disabled={busy} className={primary} onClick={()=>stage("purchase_submit","Enviada a revisión")}>Enviar a revisión</button>:null}{!receivingOnly&&order.can_approve?<button type="button" disabled={busy} className={primary} onClick={()=>stage("purchase_approve","Orden autorizada")}>Autorizar orden</button>:null}{!receivingOnly&&order.can_cancel?<button type="button" disabled={busy} className={btn} onClick={()=>stage("purchase_cancel","Orden cancelada")}>Cancelar orden</button>:null}</div></div>
  {!receivingOnly&&order.status==="submitted"&&!order.can_approve?<p className="text-xs opacity-80">Debe autorizarla otra persona con permiso de aprobación y acceso a costos.</p>:null}
  {notice?<p role={notice.ok?"status":"alert"} className="text-sm">{notice.message}</p>:null}
  <div className={styles.table} tabIndex={0} role="region" aria-label="Partidas de la orden"><table className={receivingOnly?"w-full min-w-[20rem] text-sm":"w-full min-w-[34rem] text-sm"}><thead><tr className="text-left text-xs opacity-70"><th scope="col" className="py-1">Producto</th><th scope="col">Pedido</th><th scope="col">Recibido</th><th scope="col">Pendiente</th>{!receivingOnly?<><th scope="col">Costo unitario</th><th scope="col">Condiciones</th></>:null}{!receivingOnly&&order.can_edit?<th scope="col">Acciones</th>:null}</tr></thead>
   <tbody>{order.lines.map(l=><tr key={l.id} className="border-t border-slate-300/40 dark:border-slate-700"><td className="py-2 pr-2">{l.product_name}<span className="block text-xs opacity-70">{l.sku} · {l.unit}</span></td><td className="tabular-nums">{fromBaseUnits(l.ordered,l.unit_scale)}</td><td className="tabular-nums">{fromBaseUnits(l.received,l.unit_scale)}</td><td className="tabular-nums">{fromBaseUnits(l.ordered-l.received,l.unit_scale)}</td>{!receivingOnly?<><td>{money(l.unit_cost_minor,order.currency)}</td>
    <td className="text-xs">{l.terms?`Mín. ${fromBaseUnits(l.terms.minimum_units,l.unit_scale)} · Empaque ${fromBaseUnits(l.terms.pack_units,l.unit_scale)}${roundToTerms(l.ordered,l.terms)!==l.ordered?" · No cumple":""}`:"—"}</td></>:null}
    {!receivingOnly&&order.can_edit?<td><button type="button" disabled={busy||order.lines.length===1} className="text-xs underline" onClick={()=>saveLine(l.product_id)}>Quitar</button></td>:null}</tr>)}</tbody></table></div>
  {total!==null?<p className="text-sm">Total estimado: <span className="font-semibold">{money(Math.round(total),order.currency)}</span></p>:null}
  {!receivingOnly&&order.can_edit?<div className="grid gap-2 rounded-xl border border-emerald-600/30 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]"><label className="text-xs">Agregar o cambiar producto<select className={field} value={edit.product_id} onChange={e=>setEdit(x=>({...x,product_id:e.target.value}))}><option value="">Seleccionar</option>{products.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
   <label className="text-xs">Cantidad<input inputMode="decimal" className={field} value={edit.quantity} onChange={e=>setEdit(x=>({...x,quantity:e.target.value}))}/></label>
   <label className="text-xs">Costo unitario<input inputMode="decimal" className={field} value={edit.unit_cost} onChange={e=>setEdit(x=>({...x,unit_cost:e.target.value}))}/></label>
   <button type="button" disabled={busy} className={btn+" self-end"} onClick={()=>saveLine()}>Guardar partida</button></div>:null}
  {order.can_receive?<div className="space-y-2 rounded-xl border border-emerald-600/30 p-3"><h4 className="font-medium">Recibir mercancía</h4><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
   <label className="text-xs">Partida<select className={field} value={receive.line} onChange={e=>{setLotSearch("");setReceive(x=>({...x,line:e.target.value,lot:""}))}}><option value="">Seleccionar</option>{order.lines.filter(l=>l.received<l.ordered).map(l=><option key={l.id} value={l.id}>{l.product_name} · pendiente {fromBaseUnits(l.ordered-l.received,l.unit_scale)}</option>)}</select></label>
   <label className="text-xs">Cantidad recibida<input inputMode="decimal" className={field} value={receive.quantity} onChange={e=>setReceive(x=>({...x,quantity:e.target.value}))}/></label>
   {line?.tracks_lots?<><label className="text-xs">Buscar lote<input className={field} maxLength={100} value={lotSearch} onChange={e=>{setLotSearch(e.target.value);setReceive(x=>({...x,lot:""}))}}/></label><label className="text-xs">Lote<select className={field} value={receive.lot} onChange={e=>setReceive(x=>({...x,lot:e.target.value}))}><option value="">{lotList===null?"Consultando…":"Seleccionar"}</option>{(lotList??[]).map(l=><option key={l.id} value={l.id}>{l.lot_code} · {l.expires_on??"sin caducidad"}{l.expired?" · Caducado":""}</option>)}</select></label></>:null}
   <label className="text-xs">Referencia de entrega<input maxLength={200} className={field} value={receive.delivery} onChange={e=>setReceive(x=>({...x,delivery:e.target.value}))} placeholder="Remisión o factura"/></label>
  </div><button type="button" disabled={busy} className={primary} onClick={saveReceipt}>Registrar recepción</button><p className="text-xs opacity-80">Puedes recibir por partes; las existencias se actualizan al confirmar cada recepción.</p></div>:null}
  <div><h4 className="font-medium">Historial de recepciones</h4>{(receipts??order.receipts).length===0?<p className="text-sm opacity-80">Sin recepciones.</p>:<ul className="mt-1 space-y-1 text-sm">{(receipts??order.receipts).map(r=>{const l=order.lines.find(x=>x.id===r.line_id);return <li key={r.id} className="border-b border-slate-300/40 py-1 dark:border-slate-700">{new Date(r.received_at).toLocaleString("es-MX")} · {l?.product_name??"Producto"} · {l?fromBaseUnits(r.quantity,l.unit_scale):r.quantity} · {r.delivery_reference} · {r.received_by}</li>})}</ul>}
  {receipts&&receiptTotal>receipts.length?<div className="mt-2 space-y-1"><p role="status" className="text-xs opacity-80">Se muestran {receipts.length} de {receiptTotal} recepciones.</p><button type="button" disabled={receiptsLoadingMore} onClick={loadMoreReceipts} className={btn}>{receiptsLoadingMore?"Cargando…":"Cargar más recepciones"}</button>{receiptsMoreError?<p role="alert" className="text-sm">{receiptsMoreError}</p>:null}</div>:null}</div>
 </section>;
}
function SupplierTerms({purchasing,products,suppliers,onBusy}:{purchasing:ReturnType<typeof createPurchasing>;products:readonly PurchaseProduct[];suppliers:readonly Choice[];onBusy:(b:boolean)=>void}){
 const [v,setV]=useState({product_id:"",supplier_id:"",supplier_sku:"",pack:"1",minimum:"0",lead:"0"});const [busy,setBusy]=useState(false);const [msg,setMsg]=useState<{ok:boolean;message:string}|null>(null);const req=useRequest();
 async function save(){setMsg(null);const p=products.find(x=>x.value===v.product_id);if(!p||!v.supplier_id){setMsg({ok:false,message:"Selecciona producto y proveedor."});return}
  let f;try{f={product_id:p.value,supplier_id:v.supplier_id,supplier_sku:v.supplier_sku.trim(),pack_units:toBaseUnits(v.pack,p.unitScale),minimum_units:v.minimum.trim()==="0"?0:toBaseUnits(v.minimum,p.unitScale),lead_days:Number(v.lead)};if(!Number.isInteger(f.lead_days)||f.lead_days<0||f.lead_days>3650)throw Error("Tiempo de entrega inválido.")}catch(e){setMsg({ok:false,message:e instanceof Error?e.message:"Revisa los datos."});return}
  setBusy(true);onBusy(true);try{const r=await purchasing.setTerms(f,req.id(f));if(r.ok){req.clear();setMsg({ok:true,message:"Condiciones guardadas."})}else setMsg({ok:false,message:r.message})}finally{setBusy(false);onBusy(false)}}
 return <details className="rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700"><summary className="cursor-pointer font-semibold">Condiciones del proveedor</summary>
  <p className="mt-2 text-xs opacity-80">Proveedor alternativo, código del proveedor, cantidad mínima, tamaño de empaque y tiempo de entrega por producto. Las órdenes que no las cumplan se rechazan.</p>
  <fieldset disabled={busy} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
   <label className="text-xs">Producto<select className={field} value={v.product_id} onChange={e=>setV(x=>({...x,product_id:e.target.value}))}><option value="">Seleccionar</option>{products.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
   <label className="text-xs">Proveedor<select className={field} value={v.supplier_id} onChange={e=>setV(x=>({...x,supplier_id:e.target.value}))}><option value="">Seleccionar</option>{suppliers.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
   <label className="text-xs">Código del proveedor<input maxLength={100} className={field} value={v.supplier_sku} onChange={e=>setV(x=>({...x,supplier_sku:e.target.value}))}/></label>
   <label className="text-xs">Tamaño de empaque<input inputMode="decimal" className={field} value={v.pack} onChange={e=>setV(x=>({...x,pack:e.target.value}))}/></label>
   <label className="text-xs">Cantidad mínima de pedido<input inputMode="decimal" className={field} value={v.minimum} onChange={e=>setV(x=>({...x,minimum:e.target.value}))}/></label>
   <label className="text-xs">Tiempo de entrega (días)<input inputMode="numeric" className={field} value={v.lead} onChange={e=>setV(x=>({...x,lead:e.target.value}))}/></label>
  </fieldset>{msg?<p role={msg.ok?"status":"alert"} className="mt-2 text-sm">{msg.message}</p>:null}<button type="button" disabled={busy} onClick={save} className={primary+" mt-3"}>Guardar condiciones</button></details>;
}
export function InventoryPurchasing({rpc,organizationId,scope,location,products,suppliers,canSetup,onBusy}:Props){
 const purchasing=useMemo(()=>createPurchasing(rpc,organizationId),[rpc,organizationId]);
 const lots=useMemo(()=>createLotClient(rpc,organizationId),[rpc,organizationId]);
 const transport=useMemo(()=>createInventoryTransport(rpc,organizationId),[rpc,organizationId]);
 const [orders,setOrders]=useState<{value:string;label:string;details:Record<string,unknown>}[]|null>(null);const [error,setError]=useState<string|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const [creating,setCreating]=useState(false);
 const [reload,setReload]=useState(0);
 const [history,setHistory]=useState(false);
 const [cursors,setCursors]=useState<(string|null)[]>([null]);
 const [next,setNext]=useState<string|null>(null);
 const cursor=cursors[cursors.length-1];
 const receivingOnly=!location.can_view_cost;
 const canOpen=location.can_view_cost||location.can_operate;
 const listKind=receivingOnly?"order_receiving":history?"order_history":"order";
 const title=receivingOnly?"Recepciones":"Compras";
 useEffect(()=>{
  let active=true;
  setOrders(null);
  setError(null);
  setNext(null);
  if(!canOpen)return;
  transport.lookup(location.id,scope,listKind,{after:cursor,limit:50})
   .then(r=>{if(active){setOrders(r.items);setNext(r.nextCursor)}})
   .catch(()=>{if(active)setError("No se pudieron cargar las órdenes.")});
  return()=>{active=false};
 },[transport,location.id,canOpen,scope,listKind,cursor,reload]);
 if(!canOpen)return <p className="rounded-2xl border border-slate-300/60 p-4 text-sm dark:border-slate-700">Necesitas permiso para consultar compras o recibir mercancía en esta ubicación.</p>;
 return <section aria-label={title} className="min-w-0 space-y-4">
  <header className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-lg font-semibold">{title}</h2><p className="text-sm opacity-80">{receivingOnly?"Órdenes autorizadas con mercancía pendiente de recibir.":"Borrador → revisión → autorización por otra persona → recepción parcial o completa."}</p></div>
   {!receivingOnly&&location.can_operate?<button type="button" className={primary} aria-pressed={creating} onClick={()=>{setCreating(v=>!v);setSelected(null);setHistory(false);setCursors([null])}}>{creating?"Cerrar":"Nueva orden"}</button>:null}</header>
  {!receivingOnly?<div className="flex flex-wrap gap-2" aria-label="Estado de las órdenes" role="group">
   {[false,true].map(value=><button type="button" key={String(value)} className={btn} aria-pressed={history===value} onClick={()=>{
    if(history===value)return;
    setHistory(value);setCursors([null]);setSelected(null);setCreating(false);
   }}>{value?"Historial de órdenes":"Órdenes abiertas"}</button>)}
  </div>:null}
  {!receivingOnly&&creating?<NewOrder purchasing={purchasing} location={location} products={products} suppliers={suppliers} onBusy={onBusy} onCreated={id=>{setCreating(false);setSelected(id);setReload(v=>v+1)}}/>:null}
  {error?<p role="alert">{error} <button type="button" className="underline" onClick={()=>setReload(v=>v+1)}>Reintentar</button></p>:orders===null?<p role="status">Consultando órdenes…</p>:orders.length===0?<p className="rounded-2xl border border-slate-300/60 p-4 text-sm dark:border-slate-700">{history?"No hay órdenes recibidas o canceladas en esta página.":"No hay órdenes abiertas en esta página."}</p>:
   <ul className="grid gap-2 md:grid-cols-2">{orders.map(o=><li key={o.value}><button type="button" aria-pressed={selected===o.value} onClick={()=>{setSelected(s=>s===o.value?null:o.value);setCreating(false)}} className="w-full min-w-0 rounded-2xl border border-slate-300/60 p-3 text-left text-sm aria-pressed:border-emerald-600 dark:border-slate-700"><span className="block break-words font-medium">{o.label.slice(0,o.label.lastIndexOf(" · "))}</span><span className="text-xs opacity-80">{statusLabel[String(o.details.status)]??String(o.details.status)} · {Array.isArray(o.details.lines)?o.details.lines.length:0} partidas{typeof o.details.created_at==="string"?` · ${new Date(o.details.created_at).toLocaleDateString("es-MX")}`:""}</span></button></li>)}</ul>}
  <div className="flex flex-wrap items-center gap-2 text-sm" aria-label="Paginación de órdenes" role="group">
   <button type="button" className={btn} disabled={orders===null||cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))}>Anterior</button>
   <span>Página {cursors.length}</span>
   <button type="button" className={btn} disabled={orders===null||!next} onClick={()=>{if(next)setCursors(v=>[...v,next])}}>Siguiente</button>
  </div>
  {selected?<OrderDetail key={selected} purchasing={purchasing} lots={lots} orderId={selected} location={location} products={products} receivingOnly={receivingOnly} onBusy={onBusy} onChanged={()=>setReload(v=>v+1)}/>:null}
  {!receivingOnly&&canSetup?<SupplierTerms purchasing={purchasing} products={products} suppliers={suppliers} onBusy={onBusy}/>:null}
 </section>;
}
