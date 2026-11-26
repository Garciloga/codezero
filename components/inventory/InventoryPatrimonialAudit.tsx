"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {buildPatrimonialAuditCommand,readAuditDetail,readAuditPage,readUnusedAssets,submitPatrimonialAudit,AUDIT_STATUSES,CONDITIONS,type PatrimonialAuditKind} from "../../lib/inventory/patrimonial-audit.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
type Props={rpc:InventoryRpc;organizationId:string;locationId:string;onBusy:(b:boolean)=>void};
type Row=Record<string,unknown>&{id:string};
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
const statusNames:Record<string,string>={draft:"Borrador",open:"Abierta",counting:"Contando",reconciling:"En conciliación",closed:"Cerrada",cancelled:"Cancelada"};
const dispositionNames:Record<string,string>={pending:"Pendiente",match:"Coincide",missing:"Faltante",surplus:"Sobrante",unused:"Sin uso",damaged:"Dañado"};
const conditionNames:Record<string,string>={new:"Nuevo",good:"Bueno",fair:"Regular",damaged:"Dañado",lost:"Perdido",maintenance:"Mantenimiento",stored:"En resguardo",assigned:"Asignado",loaned:"Prestado",retired:"Retirado"};
const n=(v:unknown)=>typeof v==="string"?(statusNames[v]??dispositionNames[v]??conditionNames[v]??v):"—";
const d=(v:unknown)=>typeof v==="string"&&v?v.slice(0,10):"—";
const money=(v:unknown)=>typeof v==="number"?`$${(v/100).toLocaleString("es-MX",{minimumFractionDigits:2})}`:"—";
export function InventoryPatrimonialAudit({rpc,organizationId,locationId,onBusy}:Props){
 const [tab,setTab]=useState<"sessions"|"unused">("sessions");
 const [sessions,setSessions]=useState<Row[]|null>(null);
 const [error,setError]=useState<string|null>(null);
 const [cursors,setCursors]=useState<(string|null)[]>([null]);
 const [next,setNext]=useState<string|null>(null);
 const [refresh,setRefresh]=useState(0);
 const [notice,setNotice]=useState<string|null>(null);
 const [statusFilter,setStatusFilter]=useState<string>("");
 const [selected,setSelected]=useState<Row|null>(null);
 const [lines,setLines]=useState<Row[]|null>(null);
 const [lineNext,setLineNext]=useState<string|null>(null);
 const [detailError,setDetailError]=useState<string|null>(null);
 const [unused,setUnused]=useState<Row[]|null>(null);
 const [unusedError,setUnusedError]=useState<string|null>(null);
 const [unusedNext,setUnusedNext]=useState<string|null>(null);
 const [unusedCursors,setUnusedCursors]=useState<(string|null)[]>([null]);
 const [cutoff,setCutoff]=useState("90");
 const [form,setForm]=useState<Record<string,string>>({title:"",reason:"",custodian_id:"",valuation_method:"none",useful_life_months:"60",residual_minor:""});
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState<{ok:boolean;message:string}|null>(null);
 const req=useRef<{fp:string;id:string}|null>(null);
 const cursor=cursors[cursors.length-1];
 const unusedCursor=unusedCursors[unusedCursors.length-1];
 useEffect(()=>{let active=true;setSessions(null);setError(null);setNext(null);
  readAuditPage(rpc,organizationId,locationId,{status:statusFilter?statusFilter as never:null,after:cursor}).then(r=>{if(active){setSessions(r.items);setNext(r.nextCursor)}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"No se pudieron cargar las auditorías.")});
  return()=>{active=false}},[rpc,organizationId,locationId,statusFilter,cursor,refresh]);
 useEffect(()=>{if(tab!=="unused")return;let active=true;setUnused(null);setUnusedError(null);setUnusedNext(null);
  const days=Number(cutoff);
  readUnusedAssets(rpc,organizationId,locationId,Number.isSafeInteger(days)&&days>=1?days:90,unusedCursor).then(r=>{if(active){setUnused(r.items);setUnusedNext(r.nextCursor)}}).catch(e=>{if(active)setUnusedError(e instanceof Error?e.message:"No se pudieron cargar los activos sin uso.")});
  return()=>{active=false}},[rpc,organizationId,locationId,tab,cutoff,unusedCursor,refresh]);
 async function openDetail(row:Row){
  setSelected(row);setLines(null);setLineNext(null);setDetailError(null);
  try{const r=await readAuditDetail(rpc,organizationId,row.id);setLines(r.lines);setLineNext(r.nextCursor);setSelected({...row,...r.audit,summary:r.summary})}catch(e){setDetailError(e instanceof Error?e.message:"No se pudo cargar la auditoría.")}
 }
 async function run(kind:PatrimonialAuditKind,input:Record<string,unknown>,okText:string){
  setMsg(null);let command;
  try{command=buildPatrimonialAuditCommand(kind,input)}catch(e){setMsg({ok:false,message:e instanceof Error?e.message:"Revisa los datos."});return}
  const fp=JSON.stringify(command);if(req.current?.fp!==fp)req.current={fp,id:crypto.randomUUID()};
  setBusy(true);onBusy(true);
  try{const r=await submitPatrimonialAudit(rpc,organizationId,command,req.current.id);
   if(r.ok){req.current=null;setMsg({ok:true,message:okText});setNotice(okText);setRefresh(v=>v+1);if(selected&&kind!=="plan")openDetail(selected)}
   else setMsg({ok:false,message:r.message});
  }finally{setBusy(false);onBusy(false)}
 }
 const plan=()=>run("plan",{location_id:locationId,title:form.title,reason:form.reason,custodian_id:form.custodian_id||undefined,valuation_method:form.valuation_method,useful_life_months:form.valuation_method==="straight_line"?Number(form.useful_life_months):undefined,residual_minor:form.residual_minor?Number(form.residual_minor):undefined},"Auditoría planificada. Se creó una línea por activo en resguardo.");
 return <section aria-label="Auditoría patrimonial" className="min-w-0 space-y-4">
  <header><h2 className="text-lg font-semibold">Auditoría patrimonial</h2><p className="text-sm opacity-80">Sesiones por ubicación y custodio: plan, conteo, conciliación de faltantes y sobrantes, y cierre con aprobación de otra persona. Los valores son estimaciones opcionales, no contabilidad oficial.</p></header>
  <div className="flex flex-wrap gap-2">
   <button type="button" aria-pressed={tab==="sessions"} onClick={()=>setTab("sessions")} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">Sesiones</button>
   <button type="button" aria-pressed={tab==="unused"} onClick={()=>setTab("unused")} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">Activos sin uso</button>
  </div>
  {notice?<p role="status" className="text-sm">{notice}</p>:null}
  {msg?<p role={msg.ok?"status":"alert"} className="text-sm">{msg.message}</p>:null}
  {tab==="sessions"?<>
   <fieldset disabled={busy} className="grid gap-3 rounded-2xl border border-slate-300/60 p-3 dark:border-slate-700 md:grid-cols-2">
    <legend className="px-1 text-sm font-medium">Planificar auditoría</legend>
    <label className="text-sm">Título<input className={field} maxLength={160} value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))}/></label>
    <label className="text-sm">Custodio (opcional, UUID)<input className={field} value={form.custodian_id} onChange={e=>setForm(f=>({...f,custodian_id:e.target.value}))} placeholder="Vacío: toda la ubicación"/></label>
    <label className="text-sm md:col-span-2">Motivo<textarea maxLength={500} className={field} value={form.reason} onChange={e=>setForm(f=>({...f,reason:e.target.value}))}/></label>
    <label className="text-sm">Valoración estimada<select className={field} value={form.valuation_method} onChange={e=>setForm(f=>({...f,valuation_method:e.target.value}))}><option value="none">Sin valoración</option><option value="straight_line">Lineal (estimación)</option></select></label>
    {form.valuation_method==="straight_line"?<><label className="text-sm">Vida útil (meses)<input inputMode="numeric" className={field} value={form.useful_life_months} onChange={e=>setForm(f=>({...f,useful_life_months:e.target.value}))}/></label>
    <label className="text-sm">Valor residual estimado (centavos, opcional)<input inputMode="numeric" className={field} value={form.residual_minor} onChange={e=>setForm(f=>({...f,residual_minor:e.target.value}))}/></label></>:null}
    <div className="flex items-end md:col-span-2"><button type="button" disabled={busy} onClick={plan} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Confirmando…":"Planificar auditoría"}</button></div>
    <p className="text-xs opacity-70 md:col-span-2">Al planificar se crea una línea por activo en resguardo con su costo histórico. Los conteos de existencias usan los conteos ciegos existentes: vincúlalos desde el detalle con «Vincular conteo».</p>
   </fieldset>
   <label className="block text-sm">Estado<select className={field+" max-w-xs"} value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setCursors([null])}}><option value="">Todos</option>{AUDIT_STATUSES.map(s=><option key={s} value={s}>{n(s)}</option>)}</select></label>
   {error?<p role="alert">{error} <button type="button" className="underline" onClick={()=>setRefresh(v=>v+1)}>Reintentar</button></p>:sessions===null?<p role="status">Consultando…</p>:sessions.length===0?<p className="rounded-2xl border border-slate-300/60 p-4 text-sm dark:border-slate-700">No hay auditorías en esta ubicación.</p>:
   <ul className="grid gap-3 md:grid-cols-2">{sessions.map(s=><li key={s.id} className="min-w-0 space-y-2 rounded-2xl border border-slate-300/60 bg-white/60 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/50">
    <p className="break-words font-semibold">{String(s.title??"")}</p>
    <p>{n(s.status)} · {d(s.created_at)} · Planificó: {String(s.planned_by_name??"—")}</p>
    {s.summary?<p className="text-xs opacity-80">Coinciden: {String((s.summary as Record<string,unknown>).match??"—")} · Faltantes: {String((s.summary as Record<string,unknown>).missing??"—")} · Sobrantes: {String((s.summary as Record<string,unknown>).surplus??"—")}</p>:null}
    <button type="button" onClick={()=>openDetail(s)} className="rounded-xl border px-3 py-1.5 text-xs">Ver detalle</button>
   </li>)}</ul>}
   <div className="flex flex-wrap items-center gap-3 text-sm"><button type="button" disabled={cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2 disabled:opacity-40">Anterior</button><span>Página {cursors.length}</span><button type="button" disabled={!next} onClick={()=>next&&setCursors(v=>[...v,next])} className="rounded-xl border px-3 py-2 disabled:opacity-40">Siguiente</button></div>
   {selected?<div className="space-y-3 rounded-2xl border border-emerald-600/30 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Detalle: {String(selected.title??"")}</h3><button type="button" onClick={()=>{setSelected(null);setLines(null)}} className="rounded-xl border px-3 py-1.5 text-xs">Cerrar detalle</button></div>
    <p className="text-sm">{n(selected.status)} · Valoración: {selected.valuation_method==="straight_line"?`lineal, ${String(selected.useful_life_months??"—")} meses`:"sin valoración"}</p>
    {detailError?<p role="alert" className="text-sm">{detailError} <button type="button" className="underline" onClick={()=>openDetail(selected)}>Reintentar</button></p>:lines===null?<p role="status" className="text-sm">Consultando líneas…</p>:lines.length===0?<p className="text-sm">Sin líneas en esta auditoría.</p>:
    <ul className="space-y-2 text-sm">{lines.map(l=><li key={l.id} className="rounded-xl border border-slate-300/60 p-2 dark:border-slate-700">
     <p className="break-words font-medium">{l.kind==="asset"?`${String(l.asset_tag??"")} · ${String(l.asset_name??"")}`:`${String(l.product_name??"")} · conteo ${String(l.count_session_id??"").slice(0,8)}`}</p>
     <p className="text-xs opacity-80">{l.kind==="asset"?`Esperado: ${n(l.expected_status)} · Contado: ${n(l.counted_status)}`:`Esperado: ${String(l.expected_quantity??"—")} · Contado: ${String(l.counted_quantity??"—")}`} · {n(l.disposition)}</p>
     {typeof l.historic_cost_minor==="number"?<p className="text-xs opacity-80">Costo histórico: {money(l.historic_cost_minor)}{typeof l.estimated_value_minor==="number"?` · Valor estimado: ${money(l.estimated_value_minor)}`:""}</p>:<p className="text-xs opacity-80">Valores ocultos: requieren permiso de costos.</p>}
     {selected.status==="counting"&&l.kind==="asset"?<CountForm auditId={selected.id} lineId={l.id} onSubmit={(counted,note)=>run("record_line",{audit_id:selected.id,line_id:l.id,counted_status:counted,note:note||undefined},"Conteo registrado.")} busy={busy}/>:null}
     {l.note?<p className="break-words text-xs">Nota: {String(l.note)}</p>:null}
    </li>)}</ul>}
    <AttachCountForm auditId={selected.id} disabled={selected.status!=="open"&&selected.status!=="counting"} busy={busy} onSubmit={sessionId=>run("attach_count",{audit_id:selected.id,session_id:sessionId},"Conteo vinculado. Se concilia con el conteo ciego aprobado.")}/>
    <div className="flex flex-wrap gap-2">
     {selected.status==="draft"?<button type="button" disabled={busy} onClick={()=>run("open",{audit_id:selected.id},"Auditoría abierta.")} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Abrir auditoría</button>:null}
     {selected.status==="open"?<button type="button" disabled={busy} onClick={()=>run("start_counting",{audit_id:selected.id},"Conteo iniciado.")} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Iniciar conteo</button>:null}
     {selected.status==="counting"?<button type="button" disabled={busy} onClick={()=>run("submit_reconciliation",{audit_id:selected.id},"Auditoría en conciliación. Revisa faltantes y sobrantes antes de cerrar.")} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Enviar a conciliación</button>:null}
     {selected.status==="reconciling"?<CloseForm busy={busy} onSubmit={reason=>run("close",{audit_id:selected.id,reason},"Auditoría cerrada con aprobación.")}/>:null}
     {["draft","open","counting"].includes(String(selected.status))?<CloseForm busy={busy} cancel onSubmit={reason=>run("cancel",{audit_id:selected.id,reason},"Auditoría cancelada.")}/>:null}
    </div>
    {selected.status==="reconciling"?<p className="text-xs opacity-70">El cierre lo aprueba una persona distinta de quien planificó. Las líneas quedan congeladas al cerrar; cualquier corrección posterior es un evento nuevo.</p>:null}
   </div>:null}
  </>:<>
   <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();setUnusedCursors([null]);setRefresh(v=>v+1)}}>
    <label className="text-sm">Sin actividad durante (días)<input inputMode="numeric" className={field+" w-28"} value={cutoff} onChange={e=>setCutoff(e.target.value)}/></label>
    <button type="submit" className="rounded-xl border px-3 py-2 text-sm">Actualizar reporte</button>
   </form>
   <p className="text-sm opacity-80">Equipos en resguardo sin ningún evento registrado en el periodo y sin incidencia abierta.</p>
   {unusedError?<p role="alert">{unusedError} <button type="button" className="underline" onClick={()=>setRefresh(v=>v+1)}>Reintentar</button></p>:unused===null?<p role="status">Consultando…</p>:unused.length===0?<p className="rounded-2xl border border-slate-300/60 p-4 text-sm dark:border-slate-700">No hay activos sin uso en este periodo.</p>:
   <ul className="grid gap-3 md:grid-cols-2">{unused.map(a=><li key={a.id} className="min-w-0 space-y-1 rounded-2xl border border-slate-300/60 bg-white/60 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/50">
    <p className="break-words font-semibold">{String(a.tag??"")} · {String(a.name??"")}</p>
    <p className="text-xs opacity-80">{String(a.manufacturer??"")} {String(a.model??"")} · Condición: {n(a.condition)}</p>
    <p className="text-xs opacity-80">Último evento: {d(a.last_event_at)}</p>
    {typeof a.historic_cost_minor==="number"?<p className="text-xs opacity-80">Costo histórico: {money(a.historic_cost_minor)}</p>:null}
   </li>)}</ul>}
   <div className="flex flex-wrap items-center gap-3 text-sm"><button type="button" disabled={unusedCursors.length===1} onClick={()=>setUnusedCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2 disabled:opacity-40">Anterior</button><span>Página {unusedCursors.length}</span><button type="button" disabled={!unusedNext} onClick={()=>unusedNext&&setUnusedCursors(v=>[...v,unusedNext])} className="rounded-xl border px-3 py-2 disabled:opacity-40">Siguiente</button></div>
  </>}
 </section>;
}
function CountForm({auditId,lineId,onSubmit,busy}:{auditId:string;lineId:string;onSubmit:(counted:string,note:string)=>void;busy:boolean}){
 const [counted,setCounted]=useState("");const [note,setNote]=useState("");
 return <div className="mt-2 flex flex-wrap gap-2">
  <select aria-label="Condición contada" className={field+" w-auto"} value={counted} onChange={e=>setCounted(e.target.value)}><option value="">Condición contada</option>{CONDITIONS.map(c=><option key={c} value={c}>{conditionNames[c]}</option>)}</select>
  <input aria-label="Nota" placeholder="Nota (opcional)" maxLength={500} className={field+" w-auto flex-1"} value={note} onChange={e=>setNote(e.target.value)}/>
  <button type="button" disabled={busy||!counted} onClick={()=>onSubmit(counted,note)} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Registrar conteo</button>
 </div>;
}
function AttachCountForm({auditId,disabled,busy,onSubmit}:{auditId:string;disabled:boolean;busy:boolean;onSubmit:(sessionId:string)=>void}){
 const [sessionId,setSessionId]=useState("");
 if(disabled)return <p className="text-xs opacity-70">Vincular conteos solo está disponible mientras la auditoría está abierta o contando.</p>;
 return <div className="flex flex-wrap gap-2">
  <input aria-label="Identificador de la sesión de conteo" placeholder="UUID de la sesión de conteo ciego" className={field+" flex-1"} value={sessionId} onChange={e=>setSessionId(e.target.value)}/>
  <button type="button" disabled={busy||!sessionId.trim()} onClick={()=>{onSubmit(sessionId.trim());setSessionId("")}} className="rounded-xl border px-3 py-1.5 text-xs disabled:opacity-50">Vincular conteo</button>
 </div>;
}
function CloseForm({busy,cancel,onSubmit}:{busy:boolean;cancel?:boolean;onSubmit:(reason:string)=>void}){
 const [open,setOpen]=useState(false);const [reason,setReason]=useState("");
 if(!open)return <button type="button" disabled={busy} onClick={()=>setOpen(true)} className={cancel?"rounded-xl border px-3 py-1.5 text-xs":"rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"}>{cancel?"Cancelar auditoría":"Cerrar auditoría"}</button>;
 return <div className="flex w-full flex-wrap gap-2">
  <input aria-label="Motivo" placeholder="Motivo (obligatorio)" maxLength={500} className={field+" flex-1"} value={reason} onChange={e=>setReason(e.target.value)}/>
  <button type="button" disabled={busy||!reason.trim()} onClick={()=>onSubmit(reason)} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Confirmar</button>
  <button type="button" disabled={busy} onClick={()=>setOpen(false)} className="rounded-xl border px-3 py-1.5 text-xs">Volver</button>
 </div>;
}
