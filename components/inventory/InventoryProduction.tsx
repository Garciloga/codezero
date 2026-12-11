"use client"
import {useState,useRef} from "react"
import type {InventoryRpc,WorkspaceSnapshot} from "../../lib/inventory/workspace.mjs"
import {fromBaseUnits,toBaseUnits} from "../../lib/inventory/lots.mjs"
type Recipe={id:string;name:string;sku:string;kind:string;version:number;output_qty:number;unit_scale:number;capacity:number;currency?:string;components:{name:string;sku:string;qty:number;waste:number;scale:number;short:boolean;cost:number|null}[];history:{created:string;actor:string;operation:string;batches:number;cost:number|null}[]|null}
const empty=()=>({product:"",qty:"",waste:"0",cost:""})
export function InventoryProduction({rpc,snapshot,readonly=false}:{rpc:InventoryRpc;snapshot:WorkspaceSnapshot;readonly?:boolean}){
 const loc=snapshot.location,products=snapshot.products.filter(p=>!p.tracksLots)
 const [rows,setRows]=useState([empty()]),[recipes,setRecipes]=useState<Recipe[]>([])
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("")
 const request=useRef<{key:string;id:string}|null>(null)
 async function execute(action="list",data:Record<string,unknown>={}){
  if(busy)return
  setBusy(true);setNotice("")
  try{
   const base={p_org:snapshot.access.organization_id,p_location:loc.id,p_scope:snapshot.scope.scope}
   if(action!=="list"){
    const key=JSON.stringify([action,data])
    if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()}
    const r=await rpc("inventory_production",{...base,p_request:request.current.id,p_action:action,p_data:data})
    if(r.error)throw Error()
    request.current=null;setNotice("Operación registrada")
   }
   const r=await rpc("inventory_production",{...base,p_request:null,p_action:"list",p_data:{}})
   if(r.error||!Array.isArray(r.data))throw Error()
   setRecipes(r.data);if(!r.data.length)setNotice("No hay recetas en esta ubicación")
  }catch{setNotice("Revisa existencias, permisos y conexión antes de reintentar.")}
  finally{setBusy(false)}
 }
 function units(id:string,v:string){return toBaseUnits(v,products.find(p=>p.value===id)!.unitScale)}
 const choices=<><option value="">Seleccionar producto</option>{products.map(p=><option value={p.value} key={p.value}>{p.label}</option>)}</>
 return <details className="rounded-xl border p-3 text-sm" onToggle={e=>{if(e.currentTarget.open)void execute()}}>
 <summary className="cursor-pointer">{readonly?"Disponibilidad y faltantes":"Kits y recetas"}</summary>
 <fieldset disabled={busy} className="min-w-0 space-y-3 [&_input]:w-28 [&_input]:border [&_input]:p-2 [&_select]:max-w-full [&_select]:border [&_select]:p-2 [&_button]:rounded-lg [&_button]:border [&_button]:p-2 [&_button:disabled]:opacity-50">
 {!readonly&&loc.can_operate&&loc.can_view_cost&&snapshot.scope.can_setup&&<form className="space-y-2" onSubmit={e=>{
  e.preventDefault()
  try{
   const data=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
   void execute("save",{...data,output:units(data.product,data.output),components:rows.map(r=>({product:r.product,qty:units(r.product,r.qty),waste:/^0([.,]0+)?$/.test(r.waste)?0:units(r.product,r.waste),cost:Number(r.cost)}))})
  }catch{setNotice("Revisa las unidades y decimales.")}
 }}>
 <p>Productos sin lote. Indica el costo por unidad en la fracción mínima de la moneda.</p>
 <select name="kind" aria-label="Tipo"><option value="kit">Kit</option><option value="recipe">Receta</option></select>
 <select required name="product" aria-label="Producto final">{choices}</select>
 <input required name="output" inputMode="decimal" placeholder="Producción"/>
 <input required name="currency" pattern="[A-Z]{3}" placeholder="Moneda ISO"/>
 {rows.map((r,i)=><div key={i} className="flex flex-wrap gap-2">
 <select required aria-label="Componente" value={r.product} onChange={e=>setRows(rows.map((x,j)=>i===j?{...x,product:e.target.value}:x))}>{choices}</select>
 {(["qty","waste","cost"] as const).map(k=><label key={k}>{{qty:"Cantidad",waste:"Merma",cost:"Costo"}[k]} <input required type={k==="cost"?"number":"text"} min="0" inputMode="decimal" value={r[k]} onChange={e=>setRows(rows.map((x,j)=>i===j?{...x,[k]:e.target.value}:x))}/></label>)}
 <button type="button" disabled={rows.length===1} onClick={()=>setRows(rows.filter((_,j)=>j!==i))}>Quitar</button></div>)}
 <button type="button" disabled={rows.length>=100} onClick={()=>setRows([...rows,empty()])}>Agregar componente</button>
 <button>Guardar versión</button></form>}
 <button onClick={()=>void execute()}>Actualizar disponibilidad</button>
 <p role="status">{busy?"Consultando…":notice}</p>
 {recipes.map(r=><article className="space-y-2 rounded-xl border p-3" key={r.id}>
 <h3>{r.name} · {r.sku} · {r.kind} v{r.version} · {fromBaseUnits(r.output_qty,r.unit_scale)} por ciclo · {r.capacity} ciclos disponibles</h3>
 {r.components.map(c=><p key={c.sku}>{c.short?"⚠ Insuficiente · ":""}{c.name} · {fromBaseUnits(c.qty,c.scale)} + {fromBaseUnits(c.waste,c.scale)} merma · Rendimiento {(100*c.qty/(c.qty+c.waste)).toFixed(1)}% {c.cost!==null?(" · "+c.cost+" "+r.currency+" (mín.)"):""}</p>)}
 {!readonly&&loc.can_operate&&<form onSubmit={e=>{
  e.preventDefault()
  const op=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value
  if(op)void execute(op,{recipe:r.id,batches:Number(new FormData(e.currentTarget).get("batches"))})
 }}>
 <input type="number" name="batches" aria-label="Ciclos" defaultValue={1} min={1} max={100000} required/>
 <button value="assemble" disabled={!r.capacity}>Ensamblar</button><button value="disassemble">Desensamblar</button></form>}
 {r.history?.map(h=><p key={h.created} className="break-words">{new Date(h.created).toLocaleString()} · {h.actor} · {h.operation} × {h.batches} {h.cost!==null?(" · "+h.cost+" "+r.currency+" (mín.)"):""}</p>)}
 </article>)}
 </fieldset></details>
}
