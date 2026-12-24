"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useRef,useState} from "react";
import {useInventoryLanguage} from "../../lib/inventory/language";
import {buildLifecycleCommand,readQueue,submitLifecycle,OUTCOME_CONDITIONS,type LifecycleKind,type QueueKind} from "../../lib/inventory/lifecycle.mjs";
import {fromBaseUnits,toBaseUnits} from "../../lib/inventory/lots.mjs";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
type Row=Record<string,unknown>&{id:string};
type Props={rpc:InventoryRpc;organizationId:string;locationId:string;scope:InventoryScopeId;onBusy:(b:boolean)=>void;onOpenAsset?:(id:string)=>void};
const tabs:{id:QueueKind;label:string;scope:InventoryScopeId}[]=[{id:"maintenance",label:"Mantenimiento",scope:"assets"},{id:"loans",label:"Préstamos",scope:"assets"},{id:"warranties",label:"Garantías",scope:"assets"},{id:"retirements",label:"Bajas",scope:"assets"},{id:"incidents",label:"Incidencias",scope:"assets"},{id:"reservations",label:"Reservas",scope:"assets"},{id:"reservations",label:"Reservas",scope:"operations"}];
const names:Record<string,string>={open:"Abierta",resolved:"Atendida",malfunction:"Falla",damage:"Daño",scheduled:"Programado",in_progress:"En proceso",completed:"Terminado",cancelled:"Cancelado",pending:"Pendiente",approved:"Aprobada",rejected:"Rechazada",reserved:"Reservado",partial:"Parcial",closed:"Cerrada",valid:"Vigente",expiring:"Por vencer",expired:"Vencida",unknown:"Sin registrar",preventive:"Preventivo",corrective:"Correctivo",warranty:"Garantía",inspection:"Inspección",recycle:"Reciclaje",dispose:"Desecho",donate:"Donación",sell:"Venta",loss:"Pérdida",other:"Otro",new:"Nuevo",good:"Bueno",fair:"Regular",damaged:"Dañado"};
const n=(v:unknown)=>typeof v==="string"?names[v]??v:"—";
const d=(v:unknown)=>typeof v==="string"&&v?v.slice(0,10):"—";
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
function Action({label,kind,base,needs,scale,onDone,rpc,organizationId,onBusy}:{label:string;kind:LifecycleKind;base:Record<string,unknown>;needs:("reason"|"outcome"|"condition"|"quantity")[];scale?:number;onDone:(m:string)=>void;rpc:InventoryRpc;organizationId:string;onBusy:(b:boolean)=>void}){
 const [open,setOpen]=useState(false);const [v,setV]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 const request=useRef<{fingerprint:string;id:string}|null>(null);
 async function go(){
  setErr(null);let command;
  try{const input:Record<string,unknown>={...base,...v};if(needs.includes("quantity"))input.quantity=toBaseUnits(v.quantity??"",scale??0);command=buildLifecycleCommand(kind,input)}catch(e){setErr(e instanceof Error?e.message:"Revisa los datos.");return}
  const fp=JSON.stringify(command);if(request.current?.fingerprint!==fp)request.current={fingerprint:fp,id:crypto.randomUUID()};
  setBusy(true);onBusy(true);try{const r=await submitLifecycle(rpc,organizationId,command,request.current.id);if(r.ok){request.current=null;setOpen(false);setV({});onDone(label+": confirmado por el servidor.")}else setErr(r.message)}finally{setBusy(false);onBusy(false)}
 }
 if(!open)return <LocalizedClient><button type="button" onClick={()=>setOpen(true)} className="rounded-xl border px-3 py-1.5 text-xs font-medium">{label}</button></LocalizedClient>;
 return <LocalizedClient><div className="w-full space-y-2 rounded-xl border border-emerald-600/30 p-2"><fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
  {needs.includes("quantity")?<label className="text-xs">Cantidad<input inputMode="decimal" className={field} value={v.quantity??""} onChange={e=>setV(x=>({...x,quantity:e.target.value}))}/></label>:null}
  {needs.includes("condition")?<label className="text-xs">Condición final<select className={field} value={v.condition??""} onChange={e=>setV(x=>({...x,condition:e.target.value}))}><option value="">Seleccionar</option>{OUTCOME_CONDITIONS.map(c=><option key={c} value={c}>{n(c)}</option>)}</select></label>:null}
  {needs.includes("outcome")?<label className="text-xs sm:col-span-2">Resultado<textarea maxLength={500} className={field} value={v.outcome??""} onChange={e=>setV(x=>({...x,outcome:e.target.value}))}/></label>:null}
  {needs.includes("reason")?<label className="text-xs sm:col-span-2">Motivo<textarea maxLength={500} className={field} value={v.reason??""} onChange={e=>setV(x=>({...x,reason:e.target.value}))}/></label>:null}
 </fieldset>{err?<p role="alert" className="text-xs">{err}</p>:null}<div className="flex gap-2"><button type="button" disabled={busy} onClick={go} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">{busy?"Confirmando…":"Confirmar"}</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);setErr(null)}} className="rounded-xl border px-3 py-1.5 text-xs">Cancelar</button></div></div></LocalizedClient>;
}
export function InventoryFollowUp({rpc,organizationId,locationId,scope,onBusy,onOpenAsset}:Props){
 const say=useInventoryLanguage();
 const available=tabs.filter(t=>t.scope===scope);
 const [tab,setTab]=useState<QueueKind>(available[0].id);const [rows,setRows]=useState<Row[]|null>(null);const [error,setError]=useState<string|null>(null);
 const [cursors,setCursors]=useState<(string|null)[]>([null]);const [next,setNext]=useState<string|null>(null);const [refresh,setRefresh]=useState(0);const [notice,setNotice]=useState<string|null>(null);
 const [incidentDraft,setIncidentDraft]=useState("");const [incidentSearch,setIncidentSearch]=useState("");
 const cursor=cursors[cursors.length-1];
 useEffect(()=>{let active=true;setRows(null);setError(null);setNext(null);readQueue(rpc,organizationId,locationId,scope,tab,cursor,incidentSearch).then(r=>{if(active){setRows(r.items);setNext(r.nextCursor)}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"No se pudo cargar la lista.")});return()=>{active=false}},[rpc,organizationId,locationId,scope,tab,cursor,refresh,incidentSearch]);
 const done=(m:string)=>{setNotice(m);setRefresh(v=>v+1)};
 const common={rpc,organizationId,onBusy,onDone:done};
 return <LocalizedClient><section aria-label="Seguimiento" className="min-w-0 space-y-4">
  <header><h2 className="text-lg font-semibold">Seguimiento</h2><p className="text-sm opacity-80">Pendientes de la ubicación activa. Cada acción la confirma el servidor según tus permisos.</p></header>
  <div className="flex flex-wrap gap-2">{available.map(t=><button key={t.id} type="button" aria-pressed={tab===t.id} onClick={()=>{setTab(t.id);setCursors([null]);setNotice(null)}} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{say(t.label)}</button>)}</div>
  {tab==="incidents"?<form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setIncidentSearch(incidentDraft.trim());setCursors([null])}}>
   <input type="search" maxLength={100} value={incidentDraft} onChange={e=>setIncidentDraft(e.target.value)} aria-label="Buscar incidencias por equipo" placeholder="Código o nombre del equipo" className={`${field} sm:w-auto`}/>
   <button type="submit" className="rounded-xl border px-3 py-2 text-sm">Buscar incidencias</button>
  </form>:null}
  {notice?<p role="status" className="text-sm">{notice}</p>:null}
  {error?<p role="alert">{error} <button type="button" className="underline" onClick={()=>setRefresh(v=>v+1)}>Reintentar</button></p>:rows===null?<p role="status">Consultando…</p>:rows.length===0?<p className="rounded-2xl border border-slate-300/60 p-4 text-sm dark:border-slate-700">{tab==="reservations"?"No hay reservas en esta ubicación.":tab==="loans"?"No hay préstamos activos.":tab==="retirements"?"No hay solicitudes de baja.":tab==="warranties"?"No hay equipos con garantía registrada.":tab==="incidents"?"No hay incidencias que coincidan.":"No hay mantenimientos programados."}</p>:
  <ul className="grid gap-3 md:grid-cols-2">{rows.map(r=><li key={r.id} className="min-w-0 space-y-2 rounded-2xl border border-slate-300/60 bg-white/60 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/50">
   {tab==="maintenance"?<><p translate="no" className="break-words font-semibold">{String(r.asset_name??"")} · {String(r.tag??"")}</p><p>{n(r.kind)} · {n(r.status)} · {d(r.scheduled_at)} {r.maintenance_alert==="overdue"?"· Vencido":r.maintenance_alert==="upcoming"?"· Próximo":null}</p><p translate="no" className="break-words text-xs opacity-80">{String(r.description??"")}</p>
    <div className="flex flex-wrap gap-2">{r.can_start===true?<Action {...common} label="Iniciar" kind="maintenance_start" base={{job_id:r.id}} needs={["reason"]}/>:null}{r.can_complete===true?<Action {...common} label="Terminar" kind="maintenance_complete" base={{job_id:r.id}} needs={["outcome","condition"]}/>:null}{r.status==="scheduled"&&r.can_start===true?<Action {...common} label="Cancelar mantenimiento" kind="maintenance_cancel" base={{job_id:r.id}} needs={["reason"]}/>:null}</div></>:null}
   {tab==="loans"?<><p translate="no" className="break-words font-semibold">{String(r.name??"")} · {String(r.tag??"")}</p><p>Vence: {d(r.due_at)} {r.overdue===true?<span className="ml-1 rounded-full border border-red-600/50 px-2 text-xs">Vencido</span>:null}</p>{onOpenAsset?<button type="button" onClick={()=>onOpenAsset(r.id)} className="rounded-xl border px-3 py-1.5 text-xs">Ver ficha</button>:null}</>:null}
   {tab==="warranties"?<><p translate="no" className="break-words font-semibold">{String(r.name??"")} · {String(r.tag??"")}</p><p>{n(r.status)} · Hasta {d(r.warranty_until)}{typeof r.days_remaining==="number"&&r.days_remaining>=0?` · ${r.days_remaining} días`:""}</p><p className="text-xs opacity-80">Proveedor: {String(r.supplier_name??"—")}</p></>:null}
   {tab==="retirements"?<><p translate="no" className="break-words font-semibold">{String(r.name??"")} · {String(r.tag??"")}</p><p>{n(r.status)} · {n(r.disposition)} · {d(r.requested_at)}</p><p translate="no" className="break-words text-xs opacity-80">{String(r.reason??"")}</p>
    <div className="flex flex-wrap gap-2">{r.can_decide===true?<><Action {...common} label="Aprobar baja" kind="retirement_approve" base={{retirement_id:r.id}} needs={["reason"]}/><Action {...common} label="Rechazar baja" kind="retirement_reject" base={{retirement_id:r.id}} needs={["reason"]}/></>:null}{r.can_cancel===true?<Action {...common} label="Retirar solicitud" kind="retirement_cancel" base={{retirement_id:r.id}} needs={["reason"]}/>:null}{r.status==="pending"&&r.can_decide!==true&&r.can_cancel===true?<span className="text-xs opacity-80">Debe aprobarla otra persona.</span>:null}</div></>:null}
   {tab==="incidents"?<><p translate="no" className="break-words font-semibold">{String(r.asset_name??"")} · {String(r.asset_tag??"")}</p><p>{n(r.kind)} · {n(r.status)} · {d(r.created_at)} · <span translate="no">{String(r.reporter_name??"")}</span></p><p translate="no" className="break-words text-xs opacity-80">{String(r.description??"")}</p>{r.resolution?<p className="break-words text-xs">Atención: <span translate="no">{String(r.resolution)}</span></p>:null}
    <div className="flex flex-wrap gap-2">{r.can_resolve===true?<Action {...common} label="Marcar como atendida" kind="incident_resolve" base={{incident_id:r.id}} needs={["reason"]}/>:null}{onOpenAsset?<button type="button" onClick={()=>onOpenAsset(String(r.asset_id))} className="rounded-xl border px-3 py-1.5 text-xs">Ver ficha</button>:null}</div></>:null}
   {tab==="reservations"?<><p translate="no" className="break-words font-semibold">{String(r.product_name??"")}</p><p>{n(r.status)} · Restante {fromBaseUnits(Number(r.remaining),Number(r.unit_scale))} de {fromBaseUnits(Number(r.initial_quantity),Number(r.unit_scale))}</p>
    <div className="flex flex-wrap gap-2">{r.can_fulfill===true?<Action {...common} label="Surtir" kind="fulfill" base={{reservation_id:r.id}} needs={["quantity","reason"]} scale={Number(r.unit_scale)}/>:null}{r.can_release===true?<Action {...common} label="Liberar" kind="release" base={{reservation_id:r.id}} needs={["quantity","reason"]} scale={Number(r.unit_scale)}/>:null}</div></>:null}
  </li>)}</ul>}
  <div className="flex flex-wrap items-center gap-3 text-sm"><button type="button" disabled={cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2 disabled:opacity-40">Anterior</button><span>Página {cursors.length}</span><button type="button" disabled={!next} onClick={()=>next&&setCursors(v=>[...v,next])} className="rounded-xl border px-3 py-2 disabled:opacity-40">Siguiente</button></div>
 </section></LocalizedClient>;
}
