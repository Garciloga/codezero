"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useState} from "react";
import {useInventoryLanguage} from "../../lib/inventory/language";
import {InventoryEmployeeChecklist} from "./InventoryEmployeeChecklist";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
const isId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function InventoryPeoplePanel({rpc,organizationId,locationId}:{rpc:InventoryRpc;organizationId:string;locationId:string}){
 const say=useInventoryLanguage();
 const [draft,setDraft]=useState("");const [search,setSearch]=useState("");const [members,setMembers]=useState<{id:string;label:string}[]|null>(null);const [error,setError]=useState(false);
 const [person,setPerson]=useState("");const [mode,setMode]=useState<"onboarding"|"offboarding">("onboarding");
 useEffect(()=>{let a=true;setMembers(null);setError(false);Promise.resolve(rpc("inventory_custody_options",{p_org:organizationId,p_location:locationId,p_kind:"members",p_after:null,p_limit:100,p_search:search})).then(({data,error})=>{if(error||!Array.isArray(data))throw Error();if(a)setMembers((data as {id:unknown;label:unknown}[]).filter(m=>isId(m.id)&&typeof m.label==="string") as {id:string;label:string}[])}).catch(()=>{if(a)setError(true)});return()=>{a=false}},[rpc,organizationId,locationId,search]);
 return <LocalizedClient><section aria-label="Personas" className="min-w-0 space-y-4">
  <header><h2 className="text-lg font-semibold">Personas</h2><p className="text-sm opacity-80">Checklist de equipo para la incorporación o la salida de una persona. No bloquea ningún trámite laboral.</p></header>
  <div className="flex flex-wrap gap-2">{(["onboarding","offboarding"] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>setMode(m)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{say(m==="onboarding"?"Incorporación":"persona:Salida")}</button>)}</div>
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setPerson("")}}><input aria-label="Buscar colaborador" maxLength={100} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Buscar colaborador" className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"/><button type="submit" className="rounded-xl border px-3 py-2 text-sm">Buscar</button></form>
  {error?<p role="alert" className="text-sm">No se pudo cargar el directorio.</p>:members===null?<p role="status" className="text-sm">Consultando…</p>:
   <label className="block text-sm">Colaborador<select value={person} onChange={e=>setPerson(e.target.value)} className="mt-1 block w-full max-w-md rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"><option value="">Seleccionar</option>{members.map(m=><option translate="no" key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
  {person?<InventoryEmployeeChecklist key={person+mode} rpc={rpc} organizationId={organizationId} employeeId={person} mode={mode}/>:null}
 </section></LocalizedClient>;
}
