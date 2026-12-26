"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import {createAssetReader} from "../../lib/inventory/asset-reader.mjs";
import {buildLifecycleCommand,submitLifecycle,MAINTENANCE,DISPOSITIONS,type LifecycleKind} from "../../lib/inventory/lifecycle.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
import {InventoryAssetWarranty,type Warranty} from "./InventoryAssetWarranty";
import {InventoryAssetEvidence} from "./InventoryAssetEvidence";
import {InventoryAssetDocuments} from "./InventoryAssetDocuments";
import {QrImage} from "./InventoryLabels";
import {createAssetLabel} from "../../lib/inventory/asset-label.mjs";
type Props={rpc:InventoryRpc;organizationId:string;locationId:string;assetId:string;canOperate:boolean;suppliers?:readonly {value:string;label:string}[];onCustody?:()=>void;onClose:()=>void};
type Detail=Record<string,unknown>&{id:string;tag:string;name:string;status:string;condition:string;accessories:Record<string,unknown>[];warranty?:Warranty|null;history:Record<string,unknown>[]};
const labels:Record<string,string>={stored:"En resguardo",assigned:"Asignado",loaned:"Prestado",retired:"Dado de baja",new:"Nuevo",good:"Bueno",fair:"Regular",damaged:"Dañado",lost:"Extraviado",maintenance:"Mantenimiento",assign:"Asignación",return:"Devolución",loan:"Préstamo",register:"Alta",relocate:"Traslado",condition:"Cambio de condición",retire:"Baja",preventive:"Preventivo",corrective:"Correctivo",warranty:"Garantía",inspection:"Inspección",recycle:"Reciclaje",dispose:"Desecho",donate:"Donación",sell:"Venta",other:"Otro"};
const l=(v:unknown)=>typeof v==="string"?labels[v]??v:"—";
const s=(v:unknown)=>typeof v==="string"&&v?v:"—";
const isId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
function money(c:unknown){if(!c||typeof c!=="object")return null;const {minor,currency}=c as {minor?:unknown;currency?:unknown};if(typeof minor!=="number"||!Number.isSafeInteger(minor)||typeof currency!=="string"||!/^[A-Z]{3}$/.test(currency))return null;return new Intl.NumberFormat("es-MX",{style:"currency",currency}).format(minor/100)}
export function InventoryAssetDetail({rpc,organizationId,locationId,assetId,canOperate,suppliers=[],onCustody,onClose}:Props){
 const reader=useMemo(()=>createAssetReader(rpc,organizationId),[rpc,organizationId]);
 const [asset,setAsset]=useState<Detail|null>(null);const [error,setError]=useState<string|null>(null);const [retry,setRetry]=useState(0);
 const [action,setAction]=useState<"maintenance"|"retirement"|null>(null);const [values,setValues]=useState<Record<string,string>>({});
 const [members,setMembers]=useState<{id:string;label:string}[]>([]);const [busy,setBusy]=useState(false);const [status,setStatus]=useState<{ok:boolean;message:string}|null>(null);
 const request=useRef<{fingerprint:string;id:string}|null>(null);
 useEffect(()=>{let active=true;setAsset(null);setError(null);reader.detail(assetId).then(d=>{if(active)setAsset(d as Detail)}).catch(()=>{if(active)setError("No se pudo consultar la ficha del activo.")});return()=>{active=false}},[reader,assetId,retry]);
 useEffect(()=>{let active=true;if(action!=="maintenance")return;Promise.resolve(rpc("inventory_custody_options",{p_org:organizationId,p_location:locationId,p_kind:"members",p_after:null,p_limit:100,p_search:""})).then(({data,error})=>{if(!active)return;if(error||!Array.isArray(data))throw Error();setMembers((data as {id:unknown;label:unknown}[]).filter(m=>isId(m.id)&&typeof m.label==="string") as {id:string;label:string}[])}).catch(()=>{if(active)setStatus({ok:false,message:"No se pudo cargar el directorio de responsables."})});return()=>{active=false}},[rpc,organizationId,locationId,action]);
 const set=(k:string,v:string)=>setValues(x=>({...x,[k]:v}));
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||!action)return;setStatus(null);
  const kind:LifecycleKind=action==="maintenance"?"maintenance_schedule":"retirement_request";
  let command;try{command=buildLifecycleCommand(kind,{...values,asset_id:assetId})}catch(err){setStatus({ok:false,message:err instanceof Error?err.message:"Revisa los datos."});return}
  const fingerprint=JSON.stringify(command);if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
  setBusy(true);try{const r=await submitLifecycle(rpc,organizationId,command,request.current.id);
   if(r.ok){request.current=null;setValues({});setAction(null);setStatus({ok:true,message:kind==="retirement_request"?"Solicitud de baja registrada. Debe aprobarla otra persona con permiso de aprobación.":"Mantenimiento programado."});setRetry(v=>v+1)}else setStatus({ok:false,message:r.message});
  }finally{setBusy(false)}
 }
 const [olderHistory,setOlderHistory]=useState<Detail["history"]>([]);
 const [historyBusy,setHistoryBusy]=useState(false);
 const [historyMore,setHistoryMore]=useState(true);
 const [historyError,setHistoryError]=useState(false);
 const history=[...(asset?.history??[]),...olderHistory];
 async function loadHistory(){
  const version=history.at(-1)?.expected_version;
  if(typeof version!=="number"||version<1||historyBusy)return;
  setHistoryBusy(true);
  setHistoryError(false);
  try{
   const {data,error}=await rpc("inventory_asset_history",{p_org:organizationId,p_asset:assetId,p_before:version});
   if(error||!Array.isArray(data))throw Error("History unavailable");
   setOlderHistory(rows=>[...rows,...data]);
   setHistoryMore(data.length===100);
  }catch{setHistoryError(true)}finally{setHistoryBusy(false)}
 }
 const cost=money(asset?.cost);
 const canAct=canOperate&&asset?.location_id===locationId;
 return <LocalizedClient><section aria-label="Ficha del activo" className="min-w-0 space-y-4 rounded-2xl border border-slate-300 p-4 dark:border-slate-700">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Ficha del activo</h2><button type="button" disabled={busy} onClick={onClose} className="rounded-xl border px-3 py-2 text-sm">Cerrar</button></div>
  {error?<p role="alert">{error} <button type="button" className="underline" onClick={()=>setRetry(v=>v+1)}>Reintentar</button></p>:!asset?<p role="status">Consultando ficha…</p>:<>
   <div className="flex flex-wrap items-center gap-4"><QrImage payload={createAssetLabel(organizationId,asset.id)} size={88} label={`Etiqueta QR de ${asset.tag}`}/><div className="min-w-0"><p translate="no" className="break-words text-xs opacity-70">{asset.tag}</p><p translate="no" className="break-words text-xl font-semibold">{asset.name}</p><p className="text-xs opacity-70">Para imprimir varias etiquetas usa «Etiquetas».</p></div></div>
   <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
    {[["Estado",l(asset.status)],["Condición",l(asset.condition)],["Fabricante",s(asset.manufacturer)],["Modelo",s(asset.model)],["Número de serie",s(asset.serial)],["Devolución pactada",typeof asset.due_at==="string"?asset.due_at.slice(0,10):"—"],...(cost?[["Costo",cost]]:[])].map(([k,v])=><div key={k} className="min-w-0 rounded-xl bg-slate-500/5 p-2"><dt className="text-xs opacity-70">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}
   </dl>
   <div className="flex flex-wrap gap-2">
    {canAct&&onCustody&&asset.status!=="retired"?<button type="button" disabled={busy} onClick={onCustody} className="rounded-xl border border-emerald-600 px-3 py-2 text-sm font-medium">Gestionar custodia</button>:null}
    {canAct&&asset.status==="stored"?<button type="button" disabled={busy} aria-pressed={action==="maintenance"} onClick={()=>{setAction(a=>a==="maintenance"?null:"maintenance");setValues({});setStatus(null)}} className="rounded-xl border px-3 py-2 text-sm">Programar mantenimiento</button>:null}
    {canAct&&asset.status==="stored"?<button type="button" disabled={busy} aria-pressed={action==="retirement"} onClick={()=>{setAction(a=>a==="retirement"?null:"retirement");setValues({});setStatus(null)}} className="rounded-xl border px-3 py-2 text-sm">Solicitar baja</button>:null}
   </div>
   {canAct&&asset.status!=="stored"&&asset.status!=="retired"?<p className="text-xs opacity-80">Para programar mantenimiento o solicitar la baja, primero registra la devolución del equipo.</p>:null}
   {asset.location_id&&asset.location_id!==locationId?<p className="text-sm">Para gestionar este equipo, selecciona su ubicación como «Ubicación activa».</p>:null}
   {action?<form onSubmit={submit} className="space-y-3 rounded-xl border border-emerald-600/30 p-3"><fieldset disabled={busy} className="grid gap-3 md:grid-cols-2">
    {action==="maintenance"?<>
     <label className="text-sm">Tipo<select required className={field} value={values.kind??""} onChange={e=>set("kind",e.target.value)}><option value="">Seleccionar</option>{MAINTENANCE.map(k=><option key={k} value={k}>{l(k)}</option>)}</select></label>
     <label className="text-sm">Responsable<select required className={field} value={values.responsible_id??""} onChange={e=>set("responsible_id",e.target.value)}><option value="">Seleccionar</option>{members.map(m=><option translate="no" key={m.id} value={m.id}>{m.label}</option>)}</select></label>
     <label className="text-sm">Fecha programada<input required type="datetime-local" className={field} value={values.scheduled_at??""} onChange={e=>set("scheduled_at",e.target.value)}/></label>
     <label className="text-sm md:col-span-2">Descripción del trabajo<textarea required maxLength={500} className={field} value={values.description??""} onChange={e=>set("description",e.target.value)}/></label>
    </>:<>
     <label className="text-sm">Destino de la baja<select required className={field} value={values.disposition??""} onChange={e=>set("disposition",e.target.value)}><option value="">Seleccionar</option>{DISPOSITIONS.map(k=><option key={k} value={k}>{l(k)}</option>)}</select></label>
     <label className="text-sm md:col-span-2">Motivo de la baja<textarea required maxLength={500} className={field} value={values.reason??""} onChange={e=>set("reason",e.target.value)}/></label>
    </>}
   </fieldset><button type="submit" disabled={busy} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Confirmando…":action==="maintenance"?"Programar":"Enviar solicitud"}</button></form>:null}
   {status?<p role={status.ok?"status":"alert"} className="text-sm">{status.message}</p>:null}
   <div><h3 className="font-semibold">Accesorios vinculados</h3>{asset.accessories.length===0?<p className="text-sm opacity-80">Sin accesorios vinculados visibles para ti.</p>:<ul className="mt-2 grid gap-2 sm:grid-cols-2">{asset.accessories.map(a=><li key={String(a.id)} className="min-w-0 break-words rounded-xl border border-slate-300/60 p-2 text-sm dark:border-slate-700"><span translate="no">{s(a.name)}</span> · <span translate="no">{s(a.tag)}</span>{a.serial?" · Serie "+s(a.serial):""}<span className="block text-xs opacity-70">{l(a.status)} · {l(a.condition)}</span></li>)}</ul>}<p className="mt-1 text-xs opacity-70">Para vincular o desvincular un cargador u otro accesorio usa «Vincular accesorio» o «Desvincular accesorio» en Operaciones.</p></div>
   {asset.warranty?<InventoryAssetWarranty rpc={rpc} organizationId={organizationId} assetId={assetId} initial={asset.warranty} suppliers={suppliers}/>:null}
   {asset.location_id?<InventoryAssetEvidence rpc={rpc} organizationId={organizationId} assetId={assetId}/>:null}
   <InventoryAssetDocuments rpc={rpc} organizationId={organizationId} assetId={assetId} status={asset.status} canOperate={canAct}/>
   <div><h3 className="font-semibold">Historial de custodia</h3>{history.length===0?<p className="text-sm opacity-80">Sin movimientos visibles.</p>:<ol className="mt-2 space-y-1 text-sm">{history.map((h,i)=><li key={i} className="flex flex-wrap gap-x-3 border-b border-slate-300/40 py-1 dark:border-slate-700"><span className="font-medium">{l(h.kind)}</span><span className="opacity-80">{typeof h.recorded_at==="string"?new Date(h.recorded_at).toLocaleString("es-MX"):"—"}</span>{h.condition?<span className="opacity-80">Condición: {l(h.condition)}</span>:null}</li>)}</ol>}
   {asset.history.length===100&&historyMore&&Number(history.at(-1)?.expected_version)>0?<button type="button" className="mt-2 rounded-xl border px-3 py-2 text-sm" disabled={historyBusy} onClick={loadHistory}>{historyBusy?"Consultando…":"Cargar más movimientos de custodia"}</button>:null}
   {historyError?<p role="alert">No se pudieron consultar más movimientos de custodia.</p>:null}
   <p className="mt-1 text-xs opacity-70">El historial no se edita; las correcciones quedan como movimientos nuevos.</p></div>
  </>}
 </section></LocalizedClient>;
}
