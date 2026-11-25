"use client";
import {useEffect,useRef,useState} from "react";
import {reportIncident} from "../../lib/inventory/employee.mjs";
import type {InventoryRpc} from "../../lib/inventory/workspace.mjs";
const kinds:[string,string][]=[["damage","Daño"],["loss","Pérdida o robo"],["malfunction","Falla"],["other","Otro"]];
const label=(k:string)=>kinds.find(x=>x[0]===k)?.[1]??k;
type Inc={id:string;asset_name:string;asset_tag:string;kind:string;status:string;created_at:string;resolution:string|null};
export function MyInventoryIncidents({rpc,organizationId,assets}:{rpc:InventoryRpc;organizationId:string;assets:{id:string;name:string;tag:string}[]}){
 const [asset,setAsset]=useState("");const [kind,setKind]=useState("");const [text,setText]=useState("");const [busy,setBusy]=useState(false);const [msg,setMsg]=useState<{ok:boolean;message:string}|null>(null);
 const [list,setList]=useState<Inc[]|null>(null);const [reload,setReload]=useState(0);const req=useRef<{fp:string;id:string}|null>(null);
 useEffect(()=>{let a=true;Promise.resolve(rpc("inventory_incident_read",{p_org:organizationId,p_location:null,p_mine:true})).then(({data,error})=>{if(error||!Array.isArray(data))throw Error();if(a)setList(data as Inc[])}).catch(()=>{if(a)setList([])});return()=>{a=false}},[rpc,organizationId,reload]);
 async function send(){setMsg(null);const fp=JSON.stringify([asset,kind,text.trim()]);if(req.current?.fp!==fp)req.current={fp,id:crypto.randomUUID()};
  setBusy(true);try{const r=await reportIncident(rpc,organizationId,{asset_id:asset,kind,description:text},req.current.id);if(r.ok){req.current=null;setText("");setKind("");setMsg({ok:true,message:"Incidencia enviada al responsable de inventario."});setReload(v=>v+1)}else setMsg({ok:false,message:r.message})}finally{setBusy(false)}}
 return <section aria-label="Reportar incidencia" className="space-y-3"><h2 className="text-lg font-semibold">Reportar incidencia</h2>
  {assets.length===0?<p className="text-sm opacity-80">Solo puedes reportar equipos que tienes asignados.</p>:<fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
   <label className="text-sm">Equipo<select value={asset} onChange={e=>setAsset(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"><option value="">Seleccionar</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name} · {a.tag}</option>)}</select></label>
   <label className="text-sm">Tipo<select value={kind} onChange={e=>setKind(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"><option value="">Seleccionar</option>{kinds.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="text-sm sm:col-span-2">Qué pasó<textarea maxLength={1000} value={text} onChange={e=>setText(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"/></label>
   <button type="button" onClick={send} disabled={busy||!asset||!kind||!text.trim()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:w-fit">{busy?"Enviando…":"Enviar incidencia"}</button></fieldset>}
  {msg?<p role={msg.ok?"status":"alert"} className="text-sm">{msg.message}</p>:null}
  {list&&list.length>0?<ul className="space-y-1 text-sm">{list.map(i=><li key={i.id} className="border-b border-slate-300/40 py-1 dark:border-slate-700">{label(i.kind)} · {i.asset_name} · {i.status==="open"?"Abierta":"Atendida"}{i.resolution?` · ${i.resolution}`:""}</li>)}</ul>:null}
 </section>;
}
