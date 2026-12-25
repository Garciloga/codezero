"use client";
import LocalizedClient from "../../app/components/localization/client";
import styles from "./inventory.module.css";
import {useEffect,useMemo,useRef,useState} from "react";
import {auditChanges,buildLocationEdit,buildParameters,createSettings,ENTITY,OPERATION} from "../../lib/inventory/settings.mjs";
import {createInventorySetupTransport} from "../../lib/inventory/setup-transport.mjs";
import {fromBaseUnits} from "../../lib/inventory/lots.mjs";
import type {InventoryRpc,InventoryScopeId} from "../../lib/inventory/workspace.mjs";
type Tab="grants"|"location"|"policies"|"parameters"|"audit";
const alertFields = {
 expiry_alert_days:"Aviso de caducidad (días)",
 warranty_alert_days:"Aviso de garantía (días)",
 maintenance_lead_days:"Anticipación de mantenimiento (días)",
} as const;
type Grant={user_id:string;name:string;role:string;has_seat:boolean;can_view:boolean;can_operate:boolean;can_approve:boolean;can_view_cost:boolean;implicit:boolean};
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
const yes=(b:boolean)=>b?"Sí":"No";
const show=(v:unknown)=>v===null||v===undefined||v===""?"—":typeof v==="boolean"?yes(v):String(v);
export function InventorySettingsAdmin({rpc,organizationId,scope,onBusy}:{rpc:InventoryRpc;organizationId:string;scope:InventoryScopeId;onBusy:(b:boolean)=>void}){
 const settings=useMemo(()=>createSettings(rpc,organizationId,scope),[rpc,organizationId,scope]);
 const setup=useMemo(()=>createInventorySetupTransport(rpc,organizationId,scope),[rpc,organizationId,scope]);
 const [tab,setTab]=useState<Tab>("grants");const [locations,setLocations]=useState<{id:string;label:string}[]>([]);const [members,setMembers]=useState<{id:string;label:string}[]>([]);const [loc,setLoc]=useState("");
 const [locationCursor,setLocationCursor]=useState<string|null>(null);const [memberCursor,setMemberCursor]=useState<string|null>(null);
 const [choiceBusy,setChoiceBusy]=useState(false);const [choiceError,setChoiceError]=useState<string|null>(null);
 const [data,setData]=useState<unknown>(null);const [error,setError]=useState<string|null>(null);const [reload,setReload]=useState(0);const [busy,setBusy]=useState(false);const [msg,setMsg]=useState<{ok:boolean;message:string}|null>(null);
 const [auditCursors,setAuditCursors]=useState<(string|null)[]>([null]);const [auditNext,setAuditNext]=useState<string|null>(null);
 const auditCursor=auditCursors.at(-1)??null;
 const [form,setForm]=useState<Record<string,string>>({});const req=useRef<{fp:string;id:string}|null>(null);
 useEffect(()=>{let a=true;Promise.all([setup.read("locations",{limit:100}),setup.read("members",{limit:100})]).then(([l,m])=>{if(a){setLocations(l.items);setLocationCursor(l.nextCursor);setMembers(m.items);setMemberCursor(m.nextCursor);setLoc(x=>x||l.items[0]?.id||"")}}).catch(()=>{if(a)setError("No se pudo cargar la configuración.")});return()=>{a=false}},[setup]);
 async function moreChoices(kind:"locations"|"members"){
  const after=kind==="locations"?locationCursor:memberCursor;
  if(!after||choiceBusy)return;
  setChoiceBusy(true);setChoiceError(null);
  try{
   const page=await setup.read(kind,{after,limit:100});
   if(kind==="locations"){setLocations(items=>[...items,...page.items]);setLocationCursor(page.nextCursor)}
   else{setMembers(items=>[...items,...page.items]);setMemberCursor(page.nextCursor)}
  }catch{setChoiceError("No se pudieron cargar más opciones. Vuelve a intentar.")}
  finally{setChoiceBusy(false)}
 }
 useEffect(()=>{let a=true;setData(null);setError(null);if(tab!=="parameters"&&tab!=="audit"&&!loc)return;
  if(tab==="audit"){
   setAuditNext(null);
   settings.readAudit(auditCursor).then(d=>{if(a){setData(d.items);setAuditNext(d.nextCursor)}}).catch(e=>{if(a)setError(e instanceof Error?e.message:"No se pudo consultar.")});
   return()=>{a=false};
  }
  settings.read(tab,tab==="parameters"?null:loc).then(d=>{if(a){setData(d);if(tab==="location"){const x=d as Record<string,unknown>;setForm({name:String(x.name??""),responsible_user_id:String(x.responsible_user_id??""),deputy_user_id:String(x.deputy_user_id??""),contact_email:String(x.contact_email??""),contact_phone:String(x.contact_phone??"")})}if(tab==="parameters"){const x=d as Record<string,number>;setForm({expiry_alert_days:String(x.expiry_alert_days??30),warranty_alert_days:String(x.warranty_alert_days??30),maintenance_lead_days:String(x.maintenance_lead_days??7)})}}}).catch(e=>{if(a)setError(e instanceof Error?e.message:"No se pudo consultar.")});return()=>{a=false}},[settings,tab,loc,reload,auditCursor]);
 async function run(fn:()=>Promise<{ok:boolean;message?:string}>,fp:unknown,ok:string){setMsg(null);const key=JSON.stringify(fp);if(req.current?.fp!==key)req.current={fp:key,id:crypto.randomUUID()};setBusy(true);onBusy(true);try{const r=await fn();if(r.ok){req.current=null;setMsg({ok:true,message:ok});setReload(v=>v+1)}else setMsg({ok:false,message:r.message??"No se pudo confirmar."})}finally{setBusy(false);onBusy(false)}}
 function saveLocation(active?:boolean){let f;try{f=buildLocationEdit({location_id:loc,...form,...(active===undefined?{}:{active})})}catch(e){setMsg({ok:false,message:e instanceof Error?e.message:"Revisa los datos."});return}run(()=>settings.update("location_edit",f,req.current?.id??crypto.randomUUID()).then(r=>r),f,active===false?"Ubicación desactivada.":active?"Ubicación reactivada.":"Ubicación actualizada.")}
 function saveParams(){let f;try{f=buildParameters(form)}catch(e){setMsg({ok:false,message:e instanceof Error?e.message:"Revisa los datos."});return}run(()=>settings.update("parameters",f,req.current?.id??crypto.randomUUID()),f,"Parámetros guardados.")}
 function saveGrant(g:Grant,patch:Partial<Grant>){const next={...g,...patch};if(!next.can_view){next.can_operate=false;next.can_approve=false;next.can_view_cost=false}
  const fields={location_id:loc,user_id:g.user_id,can_view:next.can_view,can_operate:next.can_operate,can_approve:next.can_approve,can_view_cost:next.can_view_cost};
  run(async()=>{const r=await setup.save("grant",fields,req.current?.id??crypto.randomUUID());return r.ok?{ok:true}:r},fields,"Permiso actualizado.")}
 const tabs:[Tab,string][]=[["grants","Permisos vigentes"],["location","Responsables y ubicación"],["policies","Políticas de reposición"],["parameters","Alertas y parámetros"],["audit","Historial de cambios"]];
 const locSel=tab!=="parameters"&&tab!=="audit"?<label className="block text-sm">Ubicación<select className={field+" mt-1 max-w-md"} value={loc} onChange={e=>setLoc(e.target.value)}>{locations.map(l=><option translate="no" key={l.id} value={l.id}>{l.label}</option>)}</select></label>:null;
 return <LocalizedClient><section aria-label="Administración de inventario" className="min-w-0 space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
  <header><h3 className="text-lg font-semibold">Administración</h3><p className="text-sm opacity-80">Consulta antes de modificar. Cada cambio queda en el historial con quién lo hizo y qué cambió.</p></header>
  <div className="flex flex-wrap gap-2">{tabs.map(([t,l])=><button key={t} type="button" disabled={busy} aria-pressed={tab===t} onClick={()=>{setTab(t);setMsg(null);setForm({});setAuditCursors([null])}} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{l}</button>)}</div>
  {locSel}
  {locSel&&locationCursor?<button type="button" disabled={choiceBusy} onClick={()=>moreChoices("locations")} className="rounded-xl border px-3 py-2 text-sm">Cargar más ubicaciones</button>:null}
  {choiceError?<p role="alert" className="text-sm">{choiceError}</p>:null}
  {msg?<p role={msg.ok?"status":"alert"} className="text-sm">{msg.message}</p>:null}
  {error?<p role="alert" className="text-sm">{error} <button type="button" className="underline" onClick={()=>setReload(v=>v+1)}>Reintentar</button></p>:data===null?<p role="status" className="text-sm">Consultando…</p>:<>
   {tab==="grants"&&Array.isArray(data)?<div className="space-y-2"><p className="text-xs opacity-80">Propietario y administración tienen acceso completo y no se modifican aquí. Solo puedes otorgar permisos a personas con asiento del módulo. Para agregar a alguien usa «Permisos» en el formulario superior.</p>
    <div className={styles.table} tabIndex={0} role="region" aria-label="Permisos por persona"><table className="w-full min-w-[36rem] text-sm"><thead><tr className="text-left text-xs opacity-70"><th scope="col" className="py-1">Persona</th><th scope="col">Consultar</th><th scope="col">Operar</th><th scope="col">Aprobar</th><th scope="col">Ver costos</th></tr></thead><tbody>
    {(data as Grant[]).map(g=><tr key={g.user_id} className="border-t border-slate-300/40 dark:border-slate-700"><td className="py-2 pr-2"><span translate="no">{g.name}</span><span className="block text-xs opacity-70">{g.implicit?"Acceso completo por rol":g.has_seat?"Con asiento":"Sin asiento"}</span></td>
     {(["can_view","can_operate","can_approve","can_view_cost"] as const).map(k=><td key={k}>{g.implicit?"Sí":<input type="checkbox" aria-label={`${k} ${g.name}`} disabled={busy||(k!=="can_view"&&!g.can_view)||(!g.has_seat&&!g[k])} checked={g[k]} onChange={e=>saveGrant(g,{[k]:e.target.checked})}/>}</td>)}</tr>)}</tbody></table></div></div>:null}
   {tab==="location"?<fieldset disabled={busy} className="grid gap-3 md:grid-cols-2">
    <label className="text-sm">Nombre<input className={field} value={form.name??""} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/></label>
    <label className="text-sm">Responsable<select className={field} value={form.responsible_user_id??""} onChange={e=>setForm(f=>({...f,responsible_user_id:e.target.value}))}><option value="">Sin responsable</option>{form.responsible_user_id&&!members.some(m=>m.id===form.responsible_user_id)?<option value={form.responsible_user_id}>Responsable actual</option>:null}{members.map(m=><option translate="no" key={m.id} value={m.id}>{m.label}</option>)}</select></label>
    <label className="text-sm">Suplente<select className={field} value={form.deputy_user_id??""} onChange={e=>setForm(f=>({...f,deputy_user_id:e.target.value}))}><option value="">Sin suplente</option>{form.deputy_user_id&&!members.some(m=>m.id===form.deputy_user_id)?<option value={form.deputy_user_id}>Suplente actual</option>:null}{members.map(m=><option translate="no" key={m.id} value={m.id}>{m.label}</option>)}</select></label>
    {memberCursor?<button type="button" disabled={choiceBusy} onClick={()=>moreChoices("members")} className="w-fit rounded-xl border px-3 py-2 text-sm md:col-span-2">Cargar más personas</button>:null}
    <label className="text-sm">Correo de contacto<input type="email" className={field} value={form.contact_email??""} onChange={e=>setForm(f=>({...f,contact_email:e.target.value}))}/></label>
    <label className="text-sm">Teléfono de contacto<input className={field} value={form.contact_phone??""} onChange={e=>setForm(f=>({...f,contact_phone:e.target.value}))}/></label>
    <div className="flex flex-wrap items-end gap-2"><button type="button" onClick={()=>saveLocation()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Guardar ubicación</button>
     {(data as Record<string,unknown>).active?<button type="button" onClick={()=>saveLocation(false)} className="rounded-xl border px-3 py-2 text-sm">Desactivar ubicación</button>:<button type="button" onClick={()=>saveLocation(true)} className="rounded-xl border px-3 py-2 text-sm">Reactivar ubicación</button>}</div>
    <p className="text-xs opacity-70 md:col-span-2">Solo se puede desactivar una ubicación sin existencias, equipos, sububicaciones ni transferencias abiertas.</p></fieldset>:null}
   {tab==="policies"&&Array.isArray(data)?((data as Record<string,unknown>[]).length===0?<p className="text-sm">Sin políticas en esta ubicación. Créalas con «Reposición» en el formulario superior.</p>:<div className={styles.table} tabIndex={0} role="region" aria-label="Políticas de reposición"><table className="w-full min-w-[32rem] text-sm"><thead><tr className="text-left text-xs opacity-70"><th scope="col" className="py-1">Producto</th><th scope="col">Mínimo</th><th scope="col">Objetivo</th><th scope="col">Seguridad</th><th scope="col">Entrega (días)</th></tr></thead><tbody>{(data as Record<string,unknown>[]).map(p=>{const sc=Number(p.unit_scale);return <tr key={String(p.product_id)} className="border-t border-slate-300/40 dark:border-slate-700"><td translate="no" className="py-2">{String(p.name)}</td><td>{fromBaseUnits(Number(p.minimum_units),sc)}</td><td>{fromBaseUnits(Number(p.target_units),sc)}</td><td>{fromBaseUnits(Number(p.safety_units),sc)}</td><td>{String(p.lead_days)}</td></tr>})}</tbody></table></div>):null}
   {tab==="parameters"?<fieldset disabled={busy} className="grid gap-3 md:grid-cols-3">
    {Object.entries(alertFields).filter(([key])=>scope==="assets"||key==="expiry_alert_days").map(([key,label])=>
     <label className="text-sm" key={key}>{label}<input inputMode="numeric" className={field} value={form[key]??""} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}/></label>
    )}
    <button type="button" onClick={saveParams} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white md:w-fit">Guardar parámetros</button><p className="text-xs opacity-70 md:col-span-3">Los avisos aparecen en Seguimiento y Nara Intelligence según el tipo de alerta.</p></fieldset>:null}
   {tab==="audit"&&Array.isArray(data)?((data as Record<string,unknown>[]).length===0?<p className="text-sm">Sin cambios registrados.</p>:<ul className="space-y-2 text-sm">{(data as Record<string,unknown>[]).map(a=><li key={String(a.id)} className="rounded-xl border border-slate-300/60 p-2 dark:border-slate-700"><p><span className="font-medium">{ENTITY[String(a.entity)]??String(a.entity)} · {OPERATION[String(a.operation)]??String(a.operation)}</span> · {String(a.actor_name??"Sistema")} · {new Date(String(a.created_at)).toLocaleString("es-MX")}</p><ul className="text-xs opacity-80">{auditChanges(a.before as Record<string,unknown>|null,a.after as Record<string,unknown>|null).slice(0,8).map(c=><li key={c.field}>{c.field}: {show(c.before)} → {show(c.after)}</li>)}</ul></li>)}</ul>):null}
  </>}
  {tab==="audit"&&(auditCursors.length>1||auditNext)?<div className="flex flex-wrap items-center gap-3 text-sm">
   <button type="button" disabled={auditCursors.length===1||(!data&&!error)} onClick={()=>setAuditCursors(v=>v.slice(0,-1))} className="rounded-xl border px-3 py-2 disabled:opacity-40">Anterior</button>
   <span>Página {auditCursors.length}</span>
   <button type="button" disabled={!auditNext} onClick={()=>{if(auditNext)setAuditCursors(v=>[...v,auditNext])}} className="rounded-xl border px-3 py-2 disabled:opacity-40">Siguiente</button>
  </div>:null}
 </section></LocalizedClient>;
}
