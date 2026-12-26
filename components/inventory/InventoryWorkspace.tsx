"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useInventoryLanguage} from "../../lib/inventory/language"
import {InventoryPatrimony} from "./InventoryPatrimony";
import {InventoryProduction} from "./InventoryProduction";
import {InventoryOffline} from "./InventoryOffline";
import {InventoryExchange} from "./InventoryExchange";
import {useEffect,useMemo,useState} from "react";
import {Archive, ArrowLeftRight, Barcode, Boxes, ClipboardCheck, LayoutGrid, Package, ScanLine, Settings, ShoppingCart, Sparkles, Users, Wrench} from "lucide-react";
import styles from "./inventory.module.css";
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
import {useOperationalMobile} from "../../app/components/mobile-operational-boundary";
const WEB_PANELS=new Set<string>(["setup","people","labels","intelligence"]);
type Props={actor:string;organizationId:string;rpc:InventoryRpc;scanner?:{scope?:string;location?:string}};
type Selection={scope:InventoryScopeId;location:string};
type Loaded={key:string;data:WorkspaceSnapshot};
const scopeLabels={assets:"Inventario de oficina",operations:"Inventario comercial"};
function InventoryWorkspaceBody({actor,organizationId,rpc,scanner}:Props){
 const t=useInventoryLanguage()
 const mobile=useOperationalMobile();
 const workspace=useMemo(()=>createInventoryWorkspace(rpc,organizationId),[rpc,organizationId]);
 const [access,setAccess]=useState<WorkspaceAccess|null>(null);
 const [selection,setSelection]=useState<Selection|null>(null);
 const [loaded,setLoaded]=useState<Loaded|null>(null);
 const [refresh,setRefresh]=useState(0);
 const [registerVersion,setRegisterVersion]=useState(0);
 const [managedAsset,setManagedAsset]=useState<string|null>(null);
 const [openAsset,setOpenAsset]=useState<string|null>(null);
 const [scanSearch,setScanSearch]=useState("");
 const [custodyNotice,setCustodyNotice]=useState(false);
 const [contextRetry,setContextRetry]=useState(0);
 const [submitting,setSubmitting]=useState(false);
 const [catalogBusy,setCatalogBusy]=useState(false);
 const [catalogError,setCatalogError]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [panel,setPanel]=useState<"overview"|"register"|"stock"|"operations"|"followup"|"purchasing"|"labels"|"scan"|"people"|"intelligence"|"setup"|"transfers"|"counts">(scanner?"scan":"overview");
 useEffect(()=>{if(mobile&&WEB_PANELS.has(panel)&&!submitting)setPanel("overview");},[mobile,panel,submitting]);
 useEffect(()=>{
  let active=true;setError(null);
  workspace.context().then(next=>{
   if(!active)return;setAccess(next);
   setSelection(prev=>{
    const s=next.scopes.find(x=>x.scope===(prev?.scope??scanner?.scope))??next.scopes[0];
    if(!s)return null;
    return {scope:s.scope,location:s.locations.find(x=>x.id===(prev?.location??scanner?.location))?.id??s.locations[0]?.id??""};
   });
  }).catch(()=>{if(active){setAccess(null);setSelection(null);setLoaded(null);setError("No se pudo consultar el acceso al inventario.")}});
  return()=>{active=false};
 },[workspace,contextRetry,scanner]);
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
 async function moreCatalogs(){
  if(!snapshot||catalogBusy)return;
  setCatalogBusy(true);
  setCatalogError(false);
  try{
   const data=await workspace.moreCatalogs(snapshot);
   setLoaded(current=>current?.key===key?{key,data}:current);
  }catch{setCatalogError(true)}finally{setCatalogBusy(false)}
 }
 return <LocalizedClient><section className={`min-w-0 space-y-5 ${styles.surface}`} aria-label="Garciloga Inventory 360">
  <header className={`rounded-3xl p-5 sm:p-7 ${styles.hero}`}>
   <div className="flex items-center gap-3">
    <Boxes aria-hidden="true" className="size-7 shrink-0 text-emerald-700 dark:text-emerald-300"/>
    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Inventario</h1>
   </div>
   <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">Consulta equipos, existencias y recomendaciones según tus permisos.</p>
  </header>
  {error?<div role="alert" className="rounded-xl border border-slate-300 p-4 dark:border-slate-700">{error} <button type="button" className="underline" disabled={submitting} onClick={()=>access?setRefresh(v=>v+1):setContextRetry(v=>v+1)}>Reintentar</button></div>:null}
  {!access&&!error?<p role="status">Consultando permisos…</p>:null}
  {access?.scopes.length===0?<p>No tienes acceso a ubicaciones de inventario.</p>:null}
  {access&&access.scopes.length>0?<div className="flex flex-wrap gap-2">{access.scopes.map(s=><button key={s.scope} type="button" disabled={submitting} aria-pressed={s.scope===selection?.scope} onClick={()=>{setSelection({scope:s.scope,location:s.locations[0]?.id??""});setPanel("overview");setManagedAsset(null);setOpenAsset(null);setScanSearch("");setCustodyNotice(false)}} className="rounded-xl border border-slate-300 px-4 py-2 text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 dark:border-slate-700">{scopeLabels[s.scope]}</button>)}</div>:null}
  {scope?.locations.length===0?<p>No hay ubicaciones configuradas. {scope.can_setup?"Crea la primera ubicación en Ajustes de inventario.":""}</p>:null}
  {!mobile&&scope?.can_setup?<button type="button" disabled={submitting} aria-pressed={panel==="setup"} onClick={()=>setPanel(v=>v==="setup"?"overview":"setup")} className="inline-flex items-center gap-2 rounded-xl border border-emerald-600 px-4 py-2 text-sm font-semibold"><Settings aria-hidden="true" className="size-4 shrink-0"/>{panel==="setup"?"Volver al inventario":"Ajustes de inventario"}</button>:null}
  {!mobile&&scope?.can_setup&&panel==="setup"?<><InventorySetupPanel rpc={rpc} organizationId={organizationId} scope={scope.scope} onBusy={setSubmitting} onSaved={()=>{setContextRetry(v=>v+1);setRefresh(v=>v+1)}}/>{scope.locations.length>0?<InventorySettingsAdmin key={scope.scope+":"+refresh} rpc={rpc} organizationId={organizationId} scope={scope.scope} onBusy={setSubmitting}/>:null}</>:null}
  {scope&&scope.locations.length>0?<label className="block text-sm font-medium">Ubicación activa<select className="mt-1 block w-full max-w-md rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900" disabled={submitting} value={selection?.location??""} onChange={e=>{setSelection({scope:scope.scope,location:e.target.value});setManagedAsset(null);setOpenAsset(null);setScanSearch("");setCustodyNotice(false)}}>{scope.locations.map(l=><option translate="no" key={l.id} value={l.id}>{l.name}</option>)}</select></label>:null}
  {panel!=="setup"&&selection?.location&&!snapshot&&!error?<p role="status">Cargando ubicación…</p>:null}
  {snapshot?.location.can_operate?<InventoryOffline key={snapshot.scope.scope+snapshot.location.id} actor={actor} rpc={rpc} snapshot={snapshot}/>:null}
  {snapshot&&panel!=="setup"?<><nav aria-label="Secciones del inventario" className={`flex flex-wrap gap-2 rounded-2xl p-2 sm:p-3 ${styles.navigation}`}>{([{id:"overview",icon:LayoutGrid,label:"Resumen"},{id:"register",icon:Archive,label:snapshot.scope.scope==="assets"?"Activos":"Existencias"},{id:"stock",icon:Package,label:"Consumibles"},{id:"operations",icon:Boxes,label:"Operaciones"},{id:"followup",icon:Wrench,label:"Seguimiento"},{id:"purchasing",icon:ShoppingCart,label:snapshot.location.can_view_cost?"Compras":"Recepciones"},{id:"scan",icon:ScanLine,label:"Escanear"},{id:"labels",icon:Barcode,label:"Etiquetas"},{id:"people",icon:Users,label:"Personas"},{id:"transfers",icon:ArrowLeftRight,label:"Transferencias"},{id:"counts",icon:ClipboardCheck,label:"Auditorías"},{id:"intelligence",icon:Sparkles,label:"Nara Intelligence"}] as const).filter(p=>(!mobile||!WEB_PANELS.has(p.id))&&(p.id!=="stock"||snapshot.scope.scope==="assets")&&(p.id!=="purchasing"||snapshot.location.can_view_cost||snapshot.location.can_operate)&&(p.id!=="people"||(snapshot.scope.scope==="assets"&&snapshot.scope.can_setup))).map(p=><button key={p.id} type="button" disabled={submitting} aria-pressed={panel===p.id} onClick={()=>{setPanel(p.id);setManagedAsset(null);setOpenAsset(null);setScanSearch("");setCustodyNotice(false)}} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-600"><p.icon aria-hidden="true" className="size-4 shrink-0"/>{t(p.label)}</button>)}</nav>
   {(panel==="operations"||panel==="purchasing")&&snapshot.limitedCatalogs?<div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={catalogBusy||submitting} className="rounded-xl border px-3 py-2 text-sm" onClick={moreCatalogs}>{catalogBusy?"Consultando catálogos…":"Cargar más opciones"}</button>
    {catalogError?<p role="alert" className="text-sm">No se pudieron cargar más opciones. Vuelve a intentar.</p>:null}
   </div>:null}
   {panel==="overview"?<InventoryDashboard model={snapshot.model}/>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&custodyNotice?<p role="status" className="text-sm">Movimiento de custodia confirmado.</p>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&managedAsset&&snapshot.location.can_operate?<InventoryCustodyPanel key={snapshot.location.id+":"+managedAsset} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} assetId={managedAsset} onBusy={setSubmitting} onClose={()=>setManagedAsset(null)} onSaved={()=>{setManagedAsset(null);setCustodyNotice(true);setRefresh(v=>v+1)}}/>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&openAsset&&!managedAsset?<InventoryAssetDetail key={snapshot.location.id+":"+openAsset} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} assetId={openAsset} suppliers={snapshot.choices.supplier} canOperate={snapshot.location.can_operate} onCustody={snapshot.location.can_operate?()=>{setManagedAsset(openAsset);setOpenAsset(null)}:undefined} onClose={()=>setOpenAsset(null)}/>:null}
   {(panel==="register"||panel==="stock")&&!managedAsset&&!openAsset?<div data-web-only="true"><InventoryExchange key={snapshot.location.id+panel+snapshot.scope.scope} rpc={rpc} org={organizationId} snapshot={snapshot} assets={panel==="register"&&snapshot.scope.scope==="assets"} refresh={()=>setRegisterVersion(v=>v+1)}/></div>:null}
   {(panel==="register"||panel==="stock")&&!managedAsset&&!(panel==="register"&&openAsset)?<InventoryRegister key={registerVersion} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope} kind={panel==="register"&&snapshot.scope.scope==="assets"?"assets":"stock"} onManageAsset={panel==="register"&&snapshot.scope.scope==="assets"&&snapshot.location.can_operate?id=>{setManagedAsset(id);setCustodyNotice(false)}:undefined} onOpenAsset={panel==="register"&&snapshot.scope.scope==="assets"?id=>{setOpenAsset(id);setCustodyNotice(false)}:undefined} initialSearch={panel==="register"?scanSearch:""}/>:null}
   {panel==="counts"||panel==="intelligence"?<InventoryPatrimony key={panel+snapshot.location.id+snapshot.scope.scope} readonly={panel==="intelligence"} snapshot={snapshot} rpc={rpc} refresh={()=>setRefresh(v=>v+1)}/>:null}
   {panel==="operations"||panel==="intelligence"?<InventoryProduction key={panel+snapshot.location.id+snapshot.scope.scope} readonly={panel==="intelligence"} snapshot={snapshot} rpc={rpc}/>:null}
   {panel==="operations"?<><p className="text-sm opacity-80">Los productos controlados por lotes piden elegir o registrar un lote; las cantidades aceptan decimales según la unidad del producto.</p><InventoryOperationsForms key={snapshot.scope.scope+":"+snapshot.location.id} allowedCommands={snapshot.allowedCommands} choices={snapshot.choices} submitCommand={async(command,requestId)=>{setSubmitting(true);try{return await workspace.submit(snapshot.scope.scope,snapshot.location.id,command,requestId)}finally{setSubmitting(false)}}} renderCommand={kind=>kind==="stock"?<InventoryStockMovement rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} locationId={snapshot.location.id} products={snapshot.products} submitCommand={async(command,requestId)=>{setSubmitting(true);try{return await workspace.submit(snapshot.scope.scope,snapshot.location.id,command,requestId)}finally{setSubmitting(false)}}}/>:null}/><button type="button" className="rounded-xl border px-3 py-2 text-sm" disabled={submitting} onClick={()=>setRefresh(v=>v+1)}>Actualizar datos</button></>:null}
   {panel==="transfers"||panel==="counts"?<InventoryFlowPanel rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} location={snapshot.location} locations={snapshot.scope.locations} kind={panel} onBusy={setSubmitting}/>:null}
   {panel==="people"&&snapshot.scope.scope==="assets"?<InventoryPeoplePanel key={snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id}/>:null}
   {panel==="labels"?<InventoryLabels key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope}/>:null}
   {panel==="scan"?<InventoryScanner organizationId={organizationId} allowAsset={snapshot.scope.scope==="assets"} cameraHref={"/inventario?"+new URLSearchParams({empresa:organizationId,escanear:"1",alcance:snapshot.scope.scope,ubicacion:snapshot.location.id}).toString()} onAsset={id=>{setPanel("register");setOpenAsset(id)}} onSearch={term=>{setScanSearch(term);setPanel("register")}}/>:null}
   {panel==="purchasing"?<InventoryPurchasing key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} location={snapshot.location} products={snapshot.products} suppliers={snapshot.choices.supplier??[]} canSetup={snapshot.scope.can_setup} onBusy={setSubmitting}/>:null}
   {panel==="followup"?<InventoryFollowUp key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope} onBusy={setSubmitting} onOpenAsset={snapshot.scope.scope==="assets"?id=>{setPanel("register");setOpenAsset(id)}:undefined}/>:null}
   {panel==="intelligence"?<><InventoryIntelligencePanel model={snapshot.intelligence}/><InventoryReplenishment key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope}/></>:null}
  </>:null}
 </section></LocalizedClient>;
}
export function InventoryWorkspace(props:Props){return <InventoryWorkspaceBody key={props.actor+props.organizationId} {...props}/>}
