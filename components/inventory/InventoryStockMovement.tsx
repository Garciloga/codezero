"use client";
import {useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import {createLotClient,fromBaseUnits,lotProblem,suggestLot,toBaseUnits,type InventoryLot} from "../../lib/inventory/lots.mjs";
import {validateCommand,type InventoryCommand} from "../../lib/inventory/commands.mjs";
import {buildLifecycleCommand,submitLifecycle} from "../../lib/inventory/lifecycle.mjs";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
type Product={value:string;label:string;tracksLots:boolean;unitScale:number};
type Result={ok:true}|{ok:false;message:string};
type Props={rpc:InventoryRpc;organizationId:string;scope:InventoryScopeId;locationId:string;products:readonly Product[];submitCommand:(command:InventoryCommand,requestId:string)=>Promise<Result>};
const movements=[["receive","Entrada"],["reserve","Reserva"],["sale","Venta"],["consume","Consumo interno"],["waste","Merma"],["customer_return","Devolución de cliente"],["supplier_return","Devolución a proveedor"]] as const;
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
export function InventoryStockMovement({rpc,organizationId,scope,locationId,products,submitCommand}:Props){
 const lots=useMemo(()=>createLotClient(rpc,organizationId),[rpc,organizationId]);
 const [productId,setProductId]=useState("");const [movement,setMovement]=useState("receive");const [amount,setAmount]=useState("");const [reason,setReason]=useState("");
 const [lotId,setLotId]=useState("");const [lotSearch,setLotSearch]=useState("");const [lotList,setLotList]=useState<InventoryLot[]|null>(null);const [lotError,setLotError]=useState<string|null>(null);const [reloadLots,setReloadLots]=useState(0);
 const [lotTotal,setLotTotal]=useState(0);const [lotNext,setLotNext]=useState<string|null>(null);const [lotLoadingMore,setLotLoadingMore]=useState(false);const [lotMoreError,setLotMoreError]=useState<string|null>(null);
 const [newCode,setNewCode]=useState("");const [newExpiry,setNewExpiry]=useState("");const [creating,setCreating]=useState(false);
 const [busy,setBusy]=useState(false);const [status,setStatus]=useState<{kind:"error"|"success";message:string}|null>(null);
 const request=useRef<{fingerprint:string;id:string}|null>(null);const lotRequest=useRef<{fingerprint:string;id:string}|null>(null);
 const product=products.find(p=>p.value===productId);
 useEffect(()=>{
  let active=true;setLotList(null);setLotError(null);setLotTotal(0);setLotNext(null);setLotMoreError(null);
  if(!product?.tracksLots)return;
  if(lotSearch.trim()){
   lots.read(locationId,scope,product.value,lotSearch).then(next=>{if(active)setLotList(next)}).catch(e=>{if(active)setLotError(e instanceof Error?e.message:"No se pudieron consultar los lotes.")});
   return()=>{active=false};
  }
  lots.readPage(locationId,scope,product.value,{limit:50}).then(page=>{if(active){setLotList(page.items);setLotTotal(page.total);setLotNext(page.nextCursor)}}).catch(e=>{if(active)setLotError(e instanceof Error?e.message:"No se pudieron consultar los lotes.")});
  return()=>{active=false};
 },[lots,locationId,scope,product,reloadLots,lotSearch]);
 async function loadMoreLots(){
  if(!product||!lotNext||lotLoadingMore)return;setLotLoadingMore(true);setLotMoreError(null);
  try{const page=await lots.readPage(locationId,scope,product.value,{after:lotNext,limit:50});setLotList(prev=>(prev??[]).concat(page.items));setLotTotal(page.total);setLotNext(page.nextCursor)}
  catch(e){setLotMoreError(e instanceof Error?e.message:"No se pudieron cargar más lotes.")}
  finally{setLotLoadingMore(false)}
 }
 useEffect(()=>{if(lotList)setLotId(prev=>lotList.some(l=>l.id===prev)?prev:suggestLot(lotList,movement)??"")},[lotList,movement]);
 let qty:number|null=null,qtyError:string|null=null;
 if(product&&amount.trim()){try{qty=toBaseUnits(amount,product.unitScale)}catch(e){qtyError=e instanceof Error?e.message:"Cantidad inválida."}}
 const lot=lotList?.find(l=>l.id===lotId);
 const problem=product?.tracksLots?lotProblem(lot,movement==="reserve"?"sale":movement,qty):null;
 async function createLot(){
  if(!product||creating)return;setCreating(true);setStatus(null);
  const fingerprint=JSON.stringify([product.value,newCode.trim(),newExpiry]);
  if(lotRequest.current?.fingerprint!==fingerprint)lotRequest.current={fingerprint,id:crypto.randomUUID()};
  try{const r=await lots.create(locationId,{product_id:product.value,lot_code:newCode,expires_on:newExpiry||null},lotRequest.current.id);
   if(r.ok){setNewCode("");setNewExpiry("");lotRequest.current=null;setLotId(r.lotId);setReloadLots(v=>v+1);setStatus({kind:"success",message:"Lote registrado."})}else setStatus({kind:"error",message:r.message});
  }catch{setStatus({kind:"error",message:"No se pudo confirmar el lote. Reintenta sin cambiar los datos."})}finally{setCreating(false)}
 }
 async function onSubmit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setStatus(null);
  if(!product){setStatus({kind:"error",message:"Selecciona un producto."});return}
  if(qty===null){setStatus({kind:"error",message:qtyError??"Escribe la cantidad."});return}
  if(product.tracksLots&&!lotId){setStatus({kind:"error",message:"Este producto se controla por lotes: selecciona o registra un lote."});return}
  if(problem){setStatus({kind:"error",message:problem});return}
  let command:InventoryCommand|ReturnType<typeof buildLifecycleCommand>;
  try{command=movement==="reserve"?buildLifecycleCommand("reserve",{product_id:product.value,location_id:locationId,lot_id:lotId,quantity:qty,reason}):validateCommand("stock",{product_id:product.value,location_id:locationId,lot_id:product.tracksLots?lotId:"",kind:movement,quantity:String(qty),reason})}catch(err){setStatus({kind:"error",message:err instanceof Error?err.message:"Revisa los campos."});return}
  const fingerprint=JSON.stringify(command);if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
  setBusy(true);
  try{const r=command.kind==="reserve"?await submitLifecycle(rpc,organizationId,command,request.current.id):await submitCommand(command as InventoryCommand,request.current.id);
   if(r.ok){setStatus({kind:"success",message:"Movimiento confirmado por el servidor."});setAmount("");setReason("");request.current=null;setReloadLots(v=>v+1)}else setStatus({kind:"error",message:r.message});
  }catch{setStatus({kind:"error",message:"No se pudo confirmar la operación. Reintenta sin cambiar los datos para conservar el identificador."})}finally{setBusy(false)}
 }
 const scale=product?.unitScale??0;
 return <form onSubmit={onSubmit} aria-label="Registrar movimiento" className="min-w-0 space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
  <h3 className="text-lg font-semibold">Registrar movimiento</h3>
  <fieldset disabled={busy} className="grid min-w-0 gap-4 md:grid-cols-2">
   <label className="min-w-0 space-y-1 text-sm font-medium"><span className="block">Producto *</span><select className={field} required value={productId} onChange={e=>{setProductId(e.target.value);setLotId("");setLotSearch("")}}><option value="">Seleccionar</option>{products.map(p=><option key={p.value} value={p.value}>{p.label}{p.tracksLots?" · por lotes":""}</option>)}</select></label>
   <label className="min-w-0 space-y-1 text-sm font-medium"><span className="block">Tipo de movimiento *</span><select className={field} value={movement} onChange={e=>setMovement(e.target.value)}>{movements.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="min-w-0 space-y-1 text-sm font-medium"><span className="block">Cantidad *</span><input className={field} required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} aria-describedby="qty-help"/>
    <span id="qty-help" className="block text-xs opacity-80">{product?(scale?`Hasta ${scale} decimales.`:"Solo números enteros.")+(qty!==null?` Se registrarán ${fromBaseUnits(qty,scale)}.`:""):"Selecciona un producto para ver su unidad."}</span>
    {qtyError?<span role="alert" className="block text-xs text-red-700 dark:text-red-300">{qtyError}</span>:null}</label>
   <label className="min-w-0 space-y-1 text-sm font-medium"><span className="block">Motivo *</span><input className={field} required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  </fieldset>
  {product?.tracksLots?<div className="min-w-0 space-y-3 rounded-xl border border-emerald-600/30 p-3">
   <p className="text-sm font-medium">Lote *</p>
   <label className="block text-sm">Buscar lote<input className={field} maxLength={100} value={lotSearch} onChange={e=>setLotSearch(e.target.value)}/></label>
   {lotError?<p role="alert" className="text-sm">{lotError} <button type="button" className="underline" onClick={()=>setReloadLots(v=>v+1)}>Reintentar</button></p>:lotList===null?<p role="status" className="text-sm">Consultando lotes…</p>:lotList.length===0?<p className="text-sm">{lotSearch.trim()?"Sin coincidencias para el código indicado.":"Este producto aún no tiene lotes. Registra uno abajo."}</p>:
   <ul className="grid gap-2 sm:grid-cols-2">{lotList.map(l=><li key={l.id}><label className="flex min-w-0 cursor-pointer items-start gap-2 rounded-xl border border-slate-300/60 p-2 text-sm dark:border-slate-700"><input type="radio" name="lot" className="mt-1" checked={lotId===l.id} onChange={()=>setLotId(l.id)}/>
    <span className="min-w-0"><span className="block break-words font-medium">{l.lot_code}{l.expired?<span className="ml-2 rounded-full border border-red-600/50 px-2 text-xs">Caducado</span>:null}</span>
    <span className="block text-xs opacity-80">Caduca: {l.expires_on??"sin fecha"} · Disponibles: {fromBaseUnits(l.available,scale)} · Físicas: {fromBaseUnits(l.physical,scale)}</span></span></label></li>)}</ul>}
   {lotList&&suggestLot(lotList,movement)===lotId&&lotId?<p className="text-xs opacity-80">Sugerido por FEFO: primero caduca, primero sale.</p>:null}
   {lotList&&!lotSearch.trim()&&lotTotal>lotList.length?<div className="space-y-1"><p role="status" className="text-xs opacity-80">Se muestran {lotList.length} de {lotTotal} lotes.</p><button type="button" disabled={lotLoadingMore} onClick={loadMoreLots} className="rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-50 dark:border-slate-700">{lotLoadingMore?"Cargando…":"Cargar más lotes"}</button>{lotMoreError?<p role="alert" className="text-sm">{lotMoreError}</p>:null}</div>:null}
   {problem?<p role="alert" className="text-sm">{problem}</p>:null}
   <div className="flex flex-wrap items-end gap-2 border-t border-slate-300/60 pt-3 dark:border-slate-700">
    <label className="min-w-0 flex-1 space-y-1 text-sm"><span className="block">Código del nuevo lote</span><input className={field} maxLength={100} value={newCode} onChange={e=>setNewCode(e.target.value)}/></label>
    <label className="min-w-0 space-y-1 text-sm"><span className="block">Fecha de caducidad</span><input type="date" className={field} value={newExpiry} onChange={e=>setNewExpiry(e.target.value)}/></label>
    <button type="button" disabled={creating||!newCode.trim()} onClick={createLot} className="rounded-xl border border-emerald-600 px-3 py-2 text-sm font-semibold disabled:opacity-50">{creating?"Registrando…":"Registrar lote"}</button>
   </div>
  </div>:null}
  {status?<p role={status.kind==="error"?"alert":"status"} className="text-sm">{status.message}</p>:null}
  <button disabled={busy} type="submit" className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy?"Confirmando…":"Guardar"}</button>
 </form>;
}
