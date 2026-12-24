"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useState} from "react";
import {buildChecklist,type ChecklistItem} from "../../lib/inventory/employee.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
const badge:Record<ChecklistItem["status"],string>={done:"Listo",pending:"Pendiente",attention:"Atender"};
export function InventoryEmployeeChecklist({rpc,organizationId,employeeId,mode}:{rpc:InventoryRpc;organizationId:string;employeeId:string;mode:"onboarding"|"offboarding"}){
 const [state,setState]=useState<{items:ChecklistItem[];open:number;note:string}|null>(null);const [error,setError]=useState<string|null>(null);const [retry,setRetry]=useState(0);
 useEffect(()=>{let a=true;setState(null);setError(null);Promise.resolve(rpc("inventory_employee_equipment",{p_org:organizationId,p_employee:employeeId})).then(({data,error})=>{if(error)throw Object.assign(Error(),{code:error.code});if(a)setState(buildChecklist(mode,data))}).catch((e:{code?:string})=>{if(a)setError(e?.code==="42501"?"Solo la administración de la empresa con licencia de Inventory Assets puede consultar el equipo de una persona.":"No se pudo consultar el equipo de la persona.")});return()=>{a=false}},[rpc,organizationId,employeeId,mode,retry]);
 return <LocalizedClient><section aria-label={mode==="onboarding"?"Equipo de incorporación":"Equipo pendiente de devolución"} className="min-w-0 space-y-2">
  <h3 className="font-semibold">{mode==="onboarding"?"Equipo de incorporación":"Equipo pendiente de devolución"}</h3>
  {error?<p role="alert" className="text-sm">{error} <button type="button" className="underline" onClick={()=>setRetry(v=>v+1)}>Reintentar</button></p>:!state?<p role="status" className="text-sm">Consultando equipo…</p>:<>
   <p className="text-sm">{state.open===0?"Todo en orden.":`${state.open} pendiente${state.open===1?"":"s"}.`}</p>
   <ul className="space-y-2">{state.items.map(i=><li key={i.key} className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-300/60 p-2 text-sm dark:border-slate-700"><span className={"shrink-0 rounded-full border px-2 text-xs "+(i.status==="done"?"border-emerald-600/50":i.status==="attention"?"border-amber-600/60":"border-slate-400/60")}>{badge[i.status]}</span><span className="min-w-0"><span className="block break-words font-medium">{i.label}</span><span className="block break-words text-xs opacity-80">{i.detail}</span></span></li>)}</ul>
   <p className="text-xs opacity-70">{state.note} Registra entregas y devoluciones en Inventory 360°; el acuse se genera desde la ficha del activo.</p></>}
 </section></LocalizedClient>;
}
