"use client"
import {useState} from "react"
import type {InventoryRpc,WorkspaceSnapshot} from "../../lib/inventory/workspace.mjs"
type Plan={id:string;due:string;ready:boolean;interval_days:number;sku:string;name:string;status:string|null;difference:number|null;unit_scale:number}
type Value={tag:string;name:string;original:number;residual:number;current_minor:number;currency:string;life_expired:boolean}
export function InventoryPatrimony({rpc,snapshot,refresh,readonly}:{rpc:InventoryRpc;snapshot:WorkspaceSnapshot;refresh:()=>void;readonly:boolean}){
 const [plans,setPlans]=useState<Plan[]>([]),[values,setValues]=useState<Value[]>([])
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("")
 const loc=snapshot.location,financial=snapshot.scope.scope==="assets"&&loc.can_view_cost
 async function run(action="list",data:Record<string,unknown>={}){
  setBusy(true);setNotice("")
  try{
   const base={p_org:snapshot.access.organization_id,p_location:loc.id,p_scope:snapshot.scope.scope}
   const reply=await rpc("inventory_patrimony",{...base,p_action:action,p_data:data})
   if(reply.error||!Array.isArray(reply.data))throw Error()
   setPlans(reply.data)
   if(action==="start"){refresh();return}
   if(action!=="list")setNotice("Guardado")
   if(financial){
    const chart=await rpc("inventory_exchange",{...base,p_action:"chart",p_kind:"valuation",p_data:{}})
    if(chart.error||!Array.isArray(chart.data))throw Error()
    setValues(chart.data)
   }
  }catch{setNotice("No se pudo completar la consulta. Revisa los datos y permisos.")}
  finally{setBusy(false)}
 }
 return <details className="rounded-xl border p-3 text-sm" onToggle={e=>{if(e.currentTarget.open)void run()}}>
 <summary className="cursor-pointer">Calendario y auditoría patrimonial</summary>
 <fieldset disabled={busy} className="min-w-0 space-y-3 [&_form]:flex [&_form]:flex-wrap [&_form]:gap-2 [&_input]:w-36 [&_input]:border [&_input]:p-2 [&_select]:max-w-full [&_select]:border [&_button]:rounded-lg [&_button]:border [&_button]:p-2">
 {!readonly&&loc.can_approve&&<form onSubmit={e=>{e.preventDefault();void run("schedule",{...Object.fromEntries(new FormData(e.currentTarget)),id:crypto.randomUUID()})}}>
 <select required name="product" aria-label="Producto"><option value="">Producto sin lote</option>{snapshot.products.filter(p=>!p.tracksLots).map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select>
 <input type="date" name="due" aria-label="Fecha" required/>
 <label>Repetir cada días (0 = extraordinario) <input type="number" min={0} max={3650} name="days" defaultValue={0} required/></label>
 <button>Programar conteo</button></form>}
 <p role="status">{busy?"Consultando…":notice}</p>
 <p>Conteos pendientes · {plans.filter(p=>!p.status&&p.ready).length}</p>
 {plans.map(p=><p key={p.id}>{p.due} · {p.sku} · {p.name} · {p.interval_days?("Cada "+p.interval_days+" días"):"Extraordinario"} · {p.status??"Programado"}
 {p.difference!==null&&<strong> {p.difference<0?"Faltante":p.difference>0?"Sobrante":"Conciliado"} {Math.abs(p.difference)/10**p.unit_scale}</strong>}
 {!readonly&&!p.status&&p.ready&&loc.can_operate&&<button onClick={()=>void run("start",{id:p.id})}>Iniciar conteo</button>}</p>)}
 {financial&&<>
 {!readonly&&loc.can_approve&&<form onSubmit={e=>{e.preventDefault();void run("value",Object.fromEntries(new FormData(e.currentTarget)))}}>
 <input name="tag" required placeholder="Código del activo"/>
 <label>Adquisición <input name="start" type="date" required/></label>
 <input name="currency" required pattern="[A-Z]{3}" placeholder="Moneda ISO"/>
 <label>Valor original (unidad mínima) <input name="original" type="number" min={0} required/></label>
 <label>Residual (unidad mínima) <input name="residual" type="number" min={0} required/></label>
 <label>Vida útil en meses <input name="months" type="number" min={1} max={1200} required/></label>
 <select name="method" aria-label="Depreciación"><option value="linear">Lineal</option><option value="none">Sin depreciación</option></select>
 <button>Guardar valoración</button></form>}
 <h3>Activos valorados · {values.length} · Vida útil agotada · {values.filter(v=>v.life_expired).length}</h3>
 {values.map(v=><div key={v.tag}><p>{v.tag} · {v.name} · Actual {v.current_minor} / {v.original} · Residual {v.residual} · {v.currency} (mín.)</p>
 <progress aria-label={v.tag} className="w-full accent-emerald-600" value={v.current_minor} max={v.original||1}/></div>)}
 </>}
 </fieldset></details>
}
