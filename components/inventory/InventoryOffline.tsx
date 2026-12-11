"use client"
import {useCallback,useEffect,useRef,useState} from "react"
import type {InventoryRpc,WorkspaceSnapshot} from "../../lib/inventory/workspace.mjs"
import {inventoryQueue,type PendingMovement} from "../../lib/inventory/offline"
import {createInventoryFlowTransport,type FlowRow} from "../../lib/inventory/flow-transport.mjs"
import {buildFlowCommand} from "../../lib/inventory/flow-fields.mjs"
import {toBaseUnits} from "../../lib/inventory/lots.mjs"
import {InventoryScanner} from "./InventoryScanner"

export function InventoryOffline({actor,rpc,snapshot}:{actor:string;rpc:InventoryRpc;snapshot:WorkspaceSnapshot}){
 const org=snapshot.access.organization_id,loc=snapshot.location.id,scope=snapshot.scope.scope
 const queue=useRef<Awaited<ReturnType<typeof inventoryQueue>>|null>(null)
 const running=useRef(false)
 const [pending,setPending]=useState<PendingMovement[]>([]),[status,setStatus]=useState(""),[busy,setBusy]=useState(false)
 const [mode,setMode]=useState("receive"),[id,setId]=useState(""),[quantity,setQuantity]=useState(""),[reason,setReason]=useState("")
 const [counts,setCounts]=useState<FlowRow[]>([]),[ready,setReady]=useState(false)
 const sync=useCallback(async(item?:PendingMovement,discard?:string)=>{
  const q=queue.current
  if(!q||running.current)return
  running.current=true;setBusy(true)
  try{
   if(item)await q.add(item)
   if(discard)await q.remove(discard)
   const before=await q.list()
   setPending(before)
   if(item){setQuantity("");setReason("")}
   if(!navigator.onLine){setStatus("Sin conexión");return}
   const code=await q.sync(rpc)
   setPending(await q.list())
   setStatus(code?("Pendiente · "+code):before.length?"Confirmado por el servidor":"En línea")
  }catch{setStatus("No se pudo verificar la cola. Revisa conexión y almacenamiento.")}
  finally{running.current=false;setBusy(false)}
 },[rpc])
 useEffect(()=>{
  let active=true
  const retry=()=>{void sync()}
  inventoryQueue(actor,org,scope,loc).then(q=>{
   if(!active){q.close();return}
   queue.current=q;setReady(true);retry()
  }).catch(()=>setStatus("Almacenamiento cifrado no disponible"))
  void createInventoryFlowTransport(rpc,org).read(loc,scope,"counts",{limit:100}).then(r=>{if(active)setCounts(r.items.filter(c=>c.can_submit))}).catch(()=>{})
  window.addEventListener("online",retry);window.addEventListener("offline",retry)
  const timer=setInterval(()=>{if(navigator.onLine&&queue.current)void queue.current.list().then(rows=>{if(active&&rows.length)retry()}).catch(()=>{})},60000)
  return()=>{active=false;window.removeEventListener("online",retry);window.removeEventListener("offline",retry);clearInterval(timer);queue.current?.close();queue.current=null}
 },[actor,org,scope,loc,rpc,sync])
 const products=snapshot.products.filter(p=>!p.tracksLots)
 function capture(){
  try{
   const product=products.find(p=>p.value===id),row=counts.find(c=>c.id===id)
   const base={id:crypto.randomUUID(),created:Date.now()}
   if(mode==="count"){
    if(!row||pending.some(p=>p.fields.session_id===row.id))throw Error()
    const cmd=buildFlowCommand("count_submit",{locationId:loc,canOperate:true,destinationIds:[],row},{quantity})
    void sync({...base,kind:"count_submit",label:row.product_name+" · "+quantity,fields:cmd.fields})
   }else{
    if(!product||!reason.trim())throw Error()
    void sync({...base,kind:"stock",label:product.label+" · "+mode+" "+quantity,fields:{product_id:id,location_id:loc,kind:mode,quantity:toBaseUnits(quantity,product.unitScale),reason:reason.trim()}})
   }
  }catch{setStatus("Revisa selección, cantidad y motivo.")}
 }
 return <details className="rounded-xl border p-3 text-sm"><summary className="cursor-pointer">Captura provisional · {pending.length} pendientes · {status}</summary>
 <p>Solo se confirma al validar en el servidor. Mantén abierta la ubicación. Para lotes usa Operaciones en línea.</p>
 {mode!=="count"&&<InventoryScanner organizationId={org} allowAsset={false} cameraHref={"/inventario?empresa="+org} onAsset={()=>setStatus("Se requiere SKU")} onSearch={sku=>{
 const match=products.find(p=>p.label.endsWith(" · "+sku)||p.value===sku)
 setId(match?.value??"");setStatus(match?match.label:"SKU no disponible")
 }}/>}
 <fieldset disabled={!ready||busy} className="flex flex-wrap gap-2 [&>*]:max-w-full [&>*]:rounded-lg [&>*]:border [&>*]:p-2">
 <select aria-label="Operación" value={mode} onChange={e=>{setMode(e.target.value);setId("")}}><option value="receive">Entrada</option><option value="consume">Salida</option><option value="count">Conteo abierto</option></select>
 <select aria-label="Selección" value={id} onChange={e=>setId(e.target.value)}><option value="">Seleccionar</option>{mode==="count"?counts.map(c=><option key={c.id} value={c.id}>{c.product_name} · {c.id}</option>):products.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select>
 <input inputMode="decimal" placeholder="Cantidad" value={quantity} onChange={e=>setQuantity(e.target.value)}/>
 {mode!=="count"&&<input placeholder="Motivo" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>}
 <button onClick={capture}>Guardar provisional</button>
 <button onClick={()=>void sync()}>Sincronizar</button>
 </fieldset>
 {pending.map((p,i)=><p key={p.id}>{p.label} · {new Date(p.created).toLocaleString()} {i===0&&["23514","22023","42501"].some(code=>status.endsWith(code))&&<button disabled={busy} onClick={()=>{if(confirm("¿Descartar el registro rechazado para volver a capturarlo?"))void sync(undefined,p.id)}}>Descartar rechazo</button>}</p>)}
 </details>
}
