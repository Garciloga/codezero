"use client";
import {useEffect,useMemo,useState} from "react";
import {createInventoryWorkspace,type InventoryRpc,type InventoryScopeId,type WorkspaceAccess,type WorkspaceSnapshot} from "../../lib/inventory/workspace.mjs";
import {InventorySetupPanel} from "./InventorySetupPanel";
import {InventoryCustodyPanel} from "./InventoryCustodyPanel";
import {InventoryFlowPanel} from "./InventoryFlowPanel";
import {InventoryRegister} from "./InventoryRegister";
import {InventoryDashboard} from "./InventoryDashboard";
import {InventoryOperationsForms} from "./InventoryOperationsForms";
import {InventoryIntelligencePanel} from "./InventoryIntelligencePanel";
import {InventoryStockMovement} from "./InventoryStockMovement";
import {InventoryAssetDetail} from "./InventoryAssetDetail";
import {InventoryFollowUp} from "./InventoryFollowUp";
import {InventoryPurchasing} from "./InventoryPurchasing";
import {InventoryLabels} from "./InventoryLabels";
import {InventoryScanner} from "./InventoryScanner";
import {InventoryPeoplePanel} from "./InventoryPeoplePanel";
import {InventoryReplenishment} from "./InventoryReplenishment";
import {InventorySettingsAdmin} from "./InventorySettingsAdmin";
type Props={organizationId:string;rpc:InventoryRpc};
type Selection={scope:InventoryScopeId;location:string};
type Loaded={key:string;data:WorkspaceSnapshot};
const scopeLabels={assets:"Inventario de oficina",operations:"Inventario comercial"};
function InventoryWorkspaceBody({organizationId,rpc}:Props){
 const workspace=useMemo(()=>createInventoryWorkspace(rpc,organizationId),[rpc,organizationId]);
 const [access,setAccess]=useState<WorkspaceAccess|null>(null);
 const [selection,setSelection]=useState<Selection|null>(null);
 const [loaded,setLoaded]=useState<Loaded|null>(null);
 const [refresh,setRefresh]=useState(0);
 const [managedAsset,setManagedAsset]=useState<string|null>(null);
 const [openAsset,setOpenAsset]=useState<string|null>(null);
 const [scanSearch,setScanSearch]=useState("");
 const [custodyNotice,setCustodyNotice]=useState(false);
 const [contextRetry,setContextRetry]=useState(0);
 const [submitting,setSubmitting]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [panel,setPanel]=useState<"overview"|"register"|"stock"|"operations"|"followup"|"purchasing"|"labels"|"scan"|"people"|"intelligence"|"setup"|"transfers"|"counts">("overview");
 useEffect(()=>{
  let active=true;setError(null);
  workspace.context().then(next=>{
   if(!active)return;setAccess(next);
   setSelection(prev=>{
    const s=next.scopes.find(x=>x.scope===prev?.scope)??next.scopes[0];
    if(!s)return null;
    return {scope:s.scope,location:s.locations.find(x=>x.id===prev?.location)?.id??s.locations[0]?.id??""};
   });
  }).catch(()=>{if(active){setAccess(null);setSelection(null);setLoaded(null);setError("No se pudo consultar el acceso al inventario.")}});
  return()=>{active=false};
 },[workspace,contextRetry]);
 const key=selection?selection.scope+":"+selection.location+":"+refresh:"";
 useEffect(()=>{
  let active=true;setError(null);
  if(!selection?.location)return;
  workspace.load(selection.scope,selection.location).then(data=>{
   if(!active)return;setAccess(data.access);setLoaded({key,data});
  }).catch(()=>{if(active){setLoaded(null);setError("No se pudo cargar la ubicación. Comprueba el acceso y vuelve a intentar.")}});
  return()=>{active=false};
 },[workspace,selection,key]);
 const snapshot=loaded?.key===key&&selection&&access?.scopes.some(s=>s.scope===selection.scope&&s.locations.some(l=>l.id===selection.location))?loaded.data:null;
 const scope=access?.scopes.find(s=>s.scope===selection?.scope);
 return <section className="min-w-0 space-y-5" aria-label="Garciloga Inventory 360">
  <header><p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">GARCILOGA · INVENTORY 360°</p><h1 className="text-2xl font-semibold">Inventario</h1><p className="text-sm opacity-80">Consulta recursos, existencias y recomendaciones según tus permisos.</p></header>
  {error?<div role="alert" className="rounded-xl border border-slate-300 p-4 dark:border-slate-700">{error} <button type="button" className="underline" disabled={submitting} onClick={()=>access?setRefresh(v=>v+1):setContextRetry(v=>v+1)}>Reintentar</button></div>:null}
  {!access&&!error?<p role="status">Consultando permisos…</p>:null}
  {access?.scopes.length===0?<p>No tienes acceso a ubicaciones de inventario.</p>:null}
  {access&&access.scopes.length>0?<div className="flex flex-wrap gap-2">{access.scopes.map(s=><button key={s.scope} type="button" disabled={submitting} aria-pressed={s.scope===selection?.scope} onClick={()=>{setSelection({scope:s.scope,location:s.locations[0]?.id??""});setPanel("overview");setManagedAsset(null);setCustodyNotice(false)}} className="rounded-xl border border-slate-300 px-4 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{scopeLabels[s.scope]}</button>)}</div>:null}
  {scope?.locations.length===0?<p>No hay ubicaciones configuradas. {scope.can_setup?"Crea la primera ubicación en Ajustes de inventario.":""}</p>:null}
  {scope?.can_setup?<button type="button" disabled={submitting} aria-pressed={panel==="setup"} onClick={()=>setPanel(v=>v==="setup"?"overview":"setup")} className="rounded-xl border border-emerald-600 px-4 py-2 text-sm font-semibold">{panel==="setup"?"Volver al inventario":"Ajustes de inventario"}</button>:null}
  {scope?.can_setup&&panel==="setup"?<><InventorySetupPanel rpc={rpc} organizationId={organizationId} scope={scope.scope} onBusy={setSubmitting} onSaved={()=>{setContextRetry(v=>v+1);setRefresh(v=>v+1)}}/>{scope.locations.length>0?<InventorySettingsAdmin key={scope.scope+":"+refresh} rpc={rpc} organizationId={organizationId} scope={scope.scope} onBusy={setSubmitting}/>:null}</>:null}
  {scope&&scope.locations.length>0?<label className="block text-sm font-medium">Ubicación activa<select className="mt-1 block w-full max-w-md rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900" disabled={submitting} value={selection?.location??""} onChange={e=>{setSelection({scope:scope.scope,location:e.target.value});setManagedAsset(null);setCustodyNotice(false)}}>{scope.locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>:null}
  {panel!=="setup"&&selection?.location&&!snapshot&&!error?<p role="status">Cargando ubicación…</p>:null}
  {snapshot&&panel!=="setup"?<><nav aria-label="Secciones del inventario" className="flex flex-wrap gap-2">{([{id:"overview",label:"Resumen"},{id:"register",label:snapshot.scope.scope==="assets"?"Activos":"Existencias"},{id:"stock",label:"Consumibles"},{id:"operations",label:"Operaciones"},{id:"followup",label:"Seguimiento"},{id:"purchasing",label:"Compras"},{id:"scan",label:"Escanear"},{id:"labels",label:"Etiquetas"},{id:"people",label:"Personas"},{id:"transfers",label:"Transferencias"},{id:"counts",label:"Auditorías"},{id:"intelligence",label:"Nara Intelligence"}] as const).filter(p=>(p.id!=="stock"||snapshot.scope.scope==="assets")&&(p.id!=="purchasing"||snapshot.location.can_view_cost)&&(p.id!=="people"||(snapshot.scope.scope==="assets"&&snapshot.scope.can_setup))).map(p=><button key={p.id} type="button" disabled={submitting} aria-pressed={panel===p.id} onClick={()=>{setPanel(p.id);setManagedAsset(null);setOpenAsset(null);setScanSearch("");setCustodyNotice(false)}} className="rounded-xl border border-slate-300 px-3 py-2 text-sm aria-pressed:border-emerald-600 dark:border-slate-700">{p.label}</button>)}</nav>
   {panel==="overview"?<InventoryDashboard model={snapshot.model}/>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&custodyNotice?<p role="status" className="text-sm">Movimiento de custodia confirmado.</p>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&managedAsset&&snapshot.location.can_operate?<InventoryCustodyPanel key={snapshot.location.id+":"+managedAsset} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} assetId={managedAsset} onBusy={setSubmitting} onClose={()=>setManagedAsset(null)} onSaved={()=>{setManagedAsset(null);setCustodyNotice(true);setRefresh(v=>v+1)}}/>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&openAsset&&!managedAsset?<InventoryAssetDetail key={snapshot.location.id+":"+openAsset} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} assetId={openAsset} canOperate={snapshot.location.can_operate} onCustody={snapshot.location.can_operate?()=>{setManagedAsset(openAsset);setOpenAsset(null)}:undefined} onClose={()=>setOpenAsset(null)}/>:null}
   {(panel==="register"||panel==="stock")&&!managedAsset&&!(panel==="register"&&openAsset)?<InventoryRegister rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope} kind={panel==="register"&&snapshot.scope.scope==="assets"?"assets":"stock"} onManageAsset={panel==="register"&&snapshot.scope.scope==="assets"&&snapshot.location.can_operate?id=>{setManagedAsset(id);setCustodyNotice(false)}:undefined} onOpenAsset={panel==="register"&&snapshot.scope.scope==="assets"?id=>{setOpenAsset(id);setCustodyNotice(false)}:undefined} initialSearch={panel==="register"?scanSearch:""}/>:null}
   {panel==="operations"?<><p className="text-sm opacity-80">Los productos controlados por lotes piden elegir o registrar un lote; las cantidades aceptan decimales según la unidad del producto.</p>{snapshot.limitedCatalogs?<p role="status">Hay más registros disponibles; la búsqueda paginada todavía no está integrada.</p>:null}<InventoryOperationsForms key={snapshot.scope.scope+":"+snapshot.location.id} allowedCommands={snapshot.allowedCommands} choices={snapshot.choices} submitCommand={async(command,requestId)=>{setSubmitting(true);try{return await workspace.submit(snapshot.scope.scope,snapshot.location.id,command,requestId)}finally{setSubmitting(false)}}} renderCommand={kind=>kind==="stock"?<InventoryStockMovement rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} locationId={snapshot.location.id} products={snapshot.products} submitCommand={async(command,requestId)=>{setSubmitting(true);try{return await workspace.submit(snapshot.scope.scope,snapshot.location.id,command,requestId)}finally{setSubmitting(false)}}}/>:null}/><button type="button" className="rounded-xl border px-3 py-2 text-sm" disabled={submitting} onClick={()=>setRefresh(v=>v+1)}>Actualizar datos</button></>:null}
   {panel==="transfers"||panel==="counts"?<InventoryFlowPanel rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} location={snapshot.location} locations={snapshot.scope.locations} kind={panel} onBusy={setSubmitting}/>:null}
   {panel==="people"&&snapshot.scope.scope==="assets"?<InventoryPeoplePanel key={snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id}/>:null}
   {panel==="labels"?<InventoryLabels key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope}/>:null}
   {panel==="scan"?<InventoryScanner organizationId={organizationId} onAsset={id=>{if(snapshot.scope.scope==="assets"){setPanel("register");setOpenAsset(id)}else{setPanel("register");setScanSearch("")}}} onSearch={term=>{setScanSearch(term);setPanel("register")}}/>:null}
   {panel==="purchasing"?<InventoryPurchasing key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} location={snapshot.location} products={snapshot.products} suppliers={snapshot.choices.supplier??[]} canSetup={snapshot.scope.can_setup} onBusy={setSubmitting}/>:null}
   {panel==="followup"?<InventoryFollowUp key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope} onBusy={setSubmitting} onOpenAsset={snapshot.scope.scope==="assets"?id=>{setPanel("register");setOpenAsset(id)}:undefined}/>:null}
   {panel==="intelligence"?<><InventoryIntelligencePanel model={snapshot.intelligence}/><InventoryReplenishment key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope}/></>:null}
  </>:null}
 </section>;
}
export function InventoryWorkspace(props:Props){return <InventoryWorkspaceBody key={props.organizationId} {...props}/>}
