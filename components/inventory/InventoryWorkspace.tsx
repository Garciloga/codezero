"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {Archive, ArrowLeftRight, Barcode, Boxes, ClipboardCheck, Layers, LayoutGrid, Package, ScanLine, Settings, ShieldCheck, ShoppingCart, Sparkles, Users, WifiOff, Wrench} from "lucide-react";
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
import {InventoryCsvImport} from "./InventoryCsvImport";
import {InventoryExportPanel} from "./InventoryExportPanel";
import {InventoryReplenishment} from "./InventoryReplenishment";
import {InventorySettingsAdmin} from "./InventorySettingsAdmin";
import {InventoryPatrimonialAudit} from "./InventoryPatrimonialAudit";
import {InventoryCommandFailures} from "./InventoryCommandFailures";
import {createLotClient} from "../../lib/inventory/lots.mjs";
import {createAlertsPager} from "../../lib/inventory/intelligence.mjs";
import {createOutbox,createIndexedDbOutboxStore,summarizeOutbox,type InventoryDraft,type InventoryDraftKind,type OutboxSummary} from "../../lib/inventory/offline-outbox.mjs";
import type {BalanceLine} from "../../lib/inventory/kits.mjs";
import {InventoryOfflineStatus} from "./InventoryOfflineStatus";
import {InventoryKits,type KitSummary,type ProductionSummary} from "./InventoryKits";
type Props={organizationId:string;rpc:InventoryRpc;scanner?:{scope?:string;location?:string}};
type Selection={scope:InventoryScopeId;location:string};
type Loaded={key:string;data:WorkspaceSnapshot};
const scopeLabels={assets:"Inventario de oficina",operations:"Inventario comercial"};
function InventoryWorkspaceBody({organizationId,rpc,scanner}:Props){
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
 const [catalogBusy,setCatalogBusy]=useState(false);
 const [catalogError,setCatalogError]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [panel,setPanel]=useState<"overview"|"register"|"stock"|"operations"|"followup"|"purchasing"|"labels"|"scan"|"people"|"intelligence"|"setup"|"transfers"|"counts"|"patrimonial"|"offline"|"kits">(scanner?"scan":"overview");
 const outbox=useMemo(()=>createOutbox(createIndexedDbOutboxStore()),[]);
 const lotClient=useMemo(()=>createLotClient(rpc,organizationId),[rpc,organizationId]);
 const [drafts,setDrafts]=useState<InventoryDraft[]>([]);
 const [offlineSummary,setOfflineSummary]=useState<OutboxSummary>(()=>summarizeOutbox([]));
 const [online,setOnline]=useState(()=>typeof navigator!=="undefined"?navigator.onLine:true);
 const [syncingDrafts,setSyncingDrafts]=useState(false);
 const [offlineNotice,setOfflineNotice]=useState<string|null>(null);
 const [kits,setKits]=useState<KitSummary[]>([]);
 const [alertsModel,setAlertsModel]=useState<WorkspaceSnapshot["intelligence"]|null>(null);
 const [loadingMoreAlerts,setLoadingMoreAlerts]=useState(false);
 const [alertsError,setAlertsError]=useState<string|null>(null);
 const [productions,setProductions]=useState<ProductionSummary[]>([]);
 const [kitBalances,setKitBalances]=useState<BalanceLine[]>([]);
 const [kitBusy,setKitBusy]=useState(false);
 const syncingDraftsRef=useRef(false);
 const prevOnlineRef=useRef(online);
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
 // El modelo de alertas vive en estado para que «Ver más alertas» acumule
 // páginas (round 2, bloque 3 G4); cada carga nueva de la ubicación lo reinicia.
 useEffect(()=>{setAlertsModel(snapshot?.intelligence??null);setAlertsError(null);},[snapshot]);
 async function loadMoreAlerts(){
  if(!snapshot||!alertsModel||loadingMoreAlerts)return;
  setLoadingMoreAlerts(true);setAlertsError(null);
  try{
   const days=await workspace.expiryDays(snapshot.scope.scope);
   const pager=createAlertsPager(rpc,organizationId,snapshot.location.id,snapshot.scope.scope,days);
   setAlertsModel(await pager.loadMore(alertsModel));
  }catch(e){setAlertsError(e instanceof Error?e.message:"No se pudieron cargar más alertas.")}
  finally{setLoadingMoreAlerts(false)}
 }
 useEffect(()=>{
  const onUp=()=>setOnline(true);
  const onDown=()=>setOnline(false);
  window.addEventListener("online",onUp);
  window.addEventListener("offline",onDown);
  return()=>{window.removeEventListener("online",onUp);window.removeEventListener("offline",onDown)};
 },[]);
 useEffect(()=>{if(panel==="offline")void refreshDrafts();},[panel,selection?.location]);
 useEffect(()=>{if(panel==="kits"&&snapshot)void refreshKitBalances();},[panel,snapshot?.location.id]);
 useEffect(()=>{if(online&&!prevOnlineRef.current)void syncDrafts();prevOnlineRef.current=online;},[online]);
 async function moreCatalogs(){
  if(!snapshot||catalogBusy)return;
  setCatalogBusy(true);
  setCatalogError(false);
  try{
   const data=await workspace.moreCatalogs(snapshot);
   setLoaded(current=>current?.key===key?{key,data}:current);
  }catch{setCatalogError(true)}finally{setCatalogBusy(false)}
 }
 async function refreshDrafts(){
  try{const rows=await outbox.listDrafts();setDrafts(rows);setOfflineSummary(summarizeOutbox(rows));}
  catch{setOfflineNotice("No se pudieron leer los borradores sin conexión de este dispositivo.");}
 }
 // inventory_submit directo (patrón de flow-transport): workspace.submit/transport
 // no aceptan count_submit ni purchase_receive (fuera de availableCommands).
 async function submitDraft(kind:InventoryDraftKind,fields:Record<string,unknown>,requestId:string){
  const {data,error}=await rpc("inventory_submit",{p_org:organizationId,p_request:requestId,p_kind:kind,p_fields:fields});
  if(error)return {ok:false as const,code:error.code,message:error.code==="42501"?"No tienes autorización para esta operación.":error.code==="23514"?"La operación no cumple las reglas de inventario.":error.code==="22023"?"Solicitud inválida o en conflicto.":"No se pudo confirmar el borrador."};
  const d=data as {ok?:unknown;event_id?:unknown;reference_id?:unknown}|null;
  if(d?.ok!==true)return {ok:false as const,message:"El servidor no confirmó el borrador."};
  return {ok:true as const,eventId:typeof d.event_id==="string"?d.event_id:typeof d.reference_id==="string"?d.reference_id:null};
 }
 // Foto de existencias del servidor para la detección de conflictos del outbox.
 // Con lote: inventory_lot_read (dato real). Sin lote no existe RPC de saldos en
 // el repo: se usa la foto del borrador y el servidor revalida al enviar
 // (un 23514 se convierte en conflicto explícito). Sin foto ni lote, [] bloquea
 // el envío como conflicto "missing" en vez de inventar un saldo.
 async function readDraftBalances(draft:InventoryDraft){
  const productId=typeof draft.fields.product_id==="string"?draft.fields.product_id:null;
  const lotId=typeof draft.fields.lot_id==="string"?draft.fields.lot_id:null;
  if(!productId)return [];
  if(lotId){
   try{
    const lots=await lotClient.read(draft.locationId,snapshot?.scope.scope??"operations",productId);
    const lot=lots.find(l=>l.id===lotId);
    return lot?[{productId,locationId:draft.locationId,lotId,physical:lot.physical,available:lot.available}]:[];
   }catch{return [];}
  }
  return draft.snapshot?.balances??[];
 }
 async function syncDrafts(){
  if(syncingDraftsRef.current)return;
  syncingDraftsRef.current=true;setSyncingDrafts(true);setOfflineNotice(null);
  try{await outbox.sync({submit:submitDraft,readBalances:readDraftBalances,online});await refreshDrafts();setRefresh(v=>v+1);}
  catch{setOfflineNotice("No se pudo sincronizar. Vuelve a intentar con conexión.");}
  finally{syncingDraftsRef.current=false;setSyncingDrafts(false);}
 }
 async function resolveDraft(draftId:string,choice:"discard"|"retry"){
  setOfflineNotice(null);
  try{
   if(choice==="discard"){await outbox.resolveConflict(draftId,"discard");}
   else{
    const all=await outbox.listDrafts();
    const draft=all.find(d=>d.id===draftId);
    if(!draft){setOfflineNotice("Borrador no encontrado.");return;}
    const balances=await readDraftBalances(draft);
    if(balances.length===0){setOfflineNotice("No se pudo leer la foto actual de existencias del servidor. Descarta el borrador o vuelve a intentar con conexión.");return;}
    await outbox.resolveConflict(draftId,"retry",{takenAt:new Date().toISOString(),balances});
   }
   await refreshDrafts();
  }catch(e){setOfflineNotice(e instanceof Error?e.message:"No se pudo resolver el conflicto.");}
 }
 async function deleteDraft(draftId:string){await outbox.deleteDraft(draftId);await refreshDrafts();}
 // Sin formulario de edición de borradores en este grupo: el outbox sí soporta
 // updateDraft, pero ningún formulario lo usa todavía.
 function editDraft(_draftId:string){setOfflineNotice("Editar un borrador aún no está disponible en esta pantalla: aquí se revisan, sincronizan y resuelven los borradores; su edición llegará con los formularios sin conexión.");}
 // Saldos para la comprobación de disponibilidad de kits: solo hay dato real
 // para productos con lotes (inventory_lot_read). Sin RPC de saldos para
 // productos sin lote, esos componentes no aportan línea y el servidor decide
 // al producir (inventory_kit_produce rechaza todo o nada si falta algo).
 async function refreshKitBalances(){
  if(!snapshot)return;
  const locationId=snapshot.location.id;
  const scope=snapshot.scope.scope;
  const settled=await Promise.allSettled(snapshot.products.filter(p=>p.tracksLots).map(async p=>{
   const lots=await lotClient.read(locationId,scope,p.value);
   return lots.map(l=>({productId:p.value,locationId,lotId:l.id,available:l.available}));
  }));
  setKitBalances(settled.flatMap(s=>s.status==="fulfilled"?s.value:[]));
 }
 async function produceKit(args:{kitId:string;version:number;quantity:number;reason:string}){
  if(!snapshot)return {ok:false as const,message:"Selecciona una ubicación activa."};
  setKitBusy(true);
  try{
   const kit=kits.find(k=>k.id===args.kitId);
   const lots:Record<string,string>={};
   for(const line of kit?.lines??[]){if(line.lotId)lots[line.productId]=line.lotId;}
   const {data,error}=await rpc("inventory_kit_produce",{p_org:organizationId,p_request:crypto.randomUUID(),p_kit:args.kitId,p_version:args.version,p_location:snapshot.location.id,p_quantity:args.quantity,p_reason:args.reason,p_lots:lots});
   if(error)return {ok:false as const,message:error.code==="42501"?"No tienes autorización para producir kits en esta ubicación.":error.code==="23514"?"Faltan existencias o falta el lote de un componente. Revisa la lista antes de producir.":error.code==="22023"?"La versión del kit ya no está activa o los datos son inválidos.":"No se pudo confirmar la producción."};
   const d=data as {ok?:unknown;production_id?:unknown}|null;
   if(d?.ok!==true)return {ok:false as const,message:"El servidor no confirmó la producción."};
   const productionId=d.production_id;
   if(typeof productionId!=="string")return {ok:false as const,message:"El servidor no confirmó la producción."};
   setProductions(prev=>[...prev,{id:productionId,kitId:args.kitId,kitName:kit?.name??args.kitId,version:args.version,quantity:args.quantity,status:"produced",createdAt:new Date().toISOString()}]);
   setRefresh(v=>v+1);
   return {ok:true as const};
  }finally{setKitBusy(false);}
 }
 async function reverseKitProduction(productionId:string,reason:string){
  if(!snapshot)return {ok:false as const,message:"Selecciona una ubicación activa."};
  setKitBusy(true);
  try{
   const {data,error}=await rpc("inventory_kit_reverse",{p_org:organizationId,p_request:crypto.randomUUID(),p_production:productionId,p_reason:reason});
   if(error)return {ok:false as const,message:error.code==="42501"?"No tienes autorización para revertir producciones.":error.code==="23514"?"La producción ya no se puede revertir o faltan existencias del producto resultante.":error.code==="22023"?"Producción desconocida o ya revertida.":"No se pudo confirmar la reversión."};
   const d=data as {ok?:unknown}|null;
   if(d?.ok!==true)return {ok:false as const,message:"El servidor no confirmó la reversión."};
   setProductions(prev=>prev.map(p=>p.id===productionId?{...p,status:"reversed"}:p));
   setRefresh(v=>v+1);
   return {ok:true as const};
  }finally{setKitBusy(false);}
 }
 // Sin RPC de creación ni lectura de kits en el SQL de G3: guardar un kit no
 // tiene endpoint de servidor (las tablas tienen RLS cerrado, sin grants).
 async function createKit(){
  return {ok:false as const,message:"Guardar kits en el servidor aún no tiene endpoint: este grupo entregó producir y revertir, pero falta el RPC de creación y lectura de kits."};
 }
 return <section className={`min-w-0 space-y-5 ${styles.surface}`} aria-label="Garciloga Inventory 360">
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
  {scope?.can_setup?<button type="button" disabled={submitting} aria-pressed={panel==="setup"} onClick={()=>setPanel(v=>v==="setup"?"overview":"setup")} className="inline-flex items-center gap-2 rounded-xl border border-emerald-600 px-4 py-2 text-sm font-semibold"><Settings aria-hidden="true" className="size-4 shrink-0"/>{panel==="setup"?"Volver al inventario":"Ajustes de inventario"}</button>:null}
  {scope?.can_setup&&panel==="setup"?<><InventorySetupPanel rpc={rpc} organizationId={organizationId} scope={scope.scope} onBusy={setSubmitting} onSaved={()=>{setContextRetry(v=>v+1);setRefresh(v=>v+1)}}/>{scope.locations.length>0?<InventorySettingsAdmin key={scope.scope+":"+refresh} rpc={rpc} organizationId={organizationId} scope={scope.scope} onBusy={setSubmitting}/>:null}<InventoryCommandFailures key={"failures:"+scope.scope+":"+refresh} rpc={rpc} organizationId={organizationId} locationId={null} onBusy={setSubmitting}/></>:null}
  {scope&&scope.locations.length>0?<label className="block text-sm font-medium">Ubicación activa<select className="mt-1 block w-full max-w-md rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900" disabled={submitting} value={selection?.location??""} onChange={e=>{setSelection({scope:scope.scope,location:e.target.value});setManagedAsset(null);setOpenAsset(null);setScanSearch("");setCustodyNotice(false)}}>{scope.locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>:null}
  {panel!=="setup"&&selection?.location&&!snapshot&&!error?<p role="status">Cargando ubicación…</p>:null}
  {snapshot&&panel!=="setup"?<><nav aria-label="Secciones del inventario" className={`flex flex-wrap gap-2 rounded-2xl p-2 sm:p-3 ${styles.navigation}`}>{([{id:"overview",icon:LayoutGrid,label:"Resumen"},{id:"register",icon:Archive,label:snapshot.scope.scope==="assets"?"Activos":"Existencias"},{id:"stock",icon:Package,label:"Consumibles"},{id:"operations",icon:Boxes,label:"Operaciones"},{id:"followup",icon:Wrench,label:"Seguimiento"},{id:"purchasing",icon:ShoppingCart,label:snapshot.location.can_view_cost?"Compras":"Recepciones"},{id:"scan",icon:ScanLine,label:"Escanear"},{id:"labels",icon:Barcode,label:"Etiquetas"},{id:"people",icon:Users,label:"Personas"},{id:"transfers",icon:ArrowLeftRight,label:"Transferencias"},{id:"counts",icon:ClipboardCheck,label:"Auditorías"},{id:"patrimonial",icon:ShieldCheck,label:"Auditoría patrimonial"},{id:"intelligence",icon:Sparkles,label:"Nara Intelligence"},{id:"offline",icon:WifiOff,label:"Borradores sin conexión"},{id:"kits",icon:Layers,label:"Kits y recetas"}] as const).filter(p=>(p.id!=="stock"||snapshot.scope.scope==="assets")&&(p.id!=="purchasing"||snapshot.location.can_view_cost||snapshot.location.can_operate)&&(p.id!=="people"||(snapshot.scope.scope==="assets"&&snapshot.scope.can_setup))&&(p.id!=="offline"||(snapshot.scope.scope==="operations"&&snapshot.location.can_operate))&&(p.id!=="kits"||(snapshot.scope.scope==="operations"&&snapshot.location.can_operate))).map(p=><button key={p.id} type="button" disabled={submitting} aria-pressed={panel===p.id} onClick={()=>{setPanel(p.id);setManagedAsset(null);setOpenAsset(null);setScanSearch("");setCustodyNotice(false)}} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-600"><p.icon aria-hidden="true" className="size-4 shrink-0"/>{p.label}</button>)}</nav>
   {(panel==="operations"||panel==="purchasing")&&snapshot.limitedCatalogs?<div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={catalogBusy||submitting} className="rounded-xl border px-3 py-2 text-sm" onClick={moreCatalogs}>{catalogBusy?"Consultando catálogos…":"Cargar más opciones"}</button>
    {catalogError?<p role="alert" className="text-sm">No se pudieron cargar más opciones. Vuelve a intentar.</p>:null}
   </div>:null}
   {panel==="overview"?<InventoryDashboard model={snapshot.model}/>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&custodyNotice?<p role="status" className="text-sm">Movimiento de custodia confirmado.</p>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&managedAsset&&snapshot.location.can_operate?<InventoryCustodyPanel key={snapshot.location.id+":"+managedAsset} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} assetId={managedAsset} onBusy={setSubmitting} onClose={()=>setManagedAsset(null)} onSaved={()=>{setManagedAsset(null);setCustodyNotice(true);setRefresh(v=>v+1)}}/>:null}
   {panel==="register"&&snapshot.scope.scope==="assets"&&openAsset&&!managedAsset?<InventoryAssetDetail key={snapshot.location.id+":"+openAsset} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} assetId={openAsset} suppliers={snapshot.choices.supplier} canOperate={snapshot.location.can_operate} onCustody={snapshot.location.can_operate?()=>{setManagedAsset(openAsset);setOpenAsset(null)}:undefined} onClose={()=>setOpenAsset(null)}/>:null}
   {(panel==="register"||panel==="stock")&&!managedAsset&&!(panel==="register"&&openAsset)?<InventoryRegister rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope} kind={panel==="register"&&snapshot.scope.scope==="assets"?"assets":"stock"} onManageAsset={panel==="register"&&snapshot.scope.scope==="assets"&&snapshot.location.can_operate?id=>{setManagedAsset(id);setCustodyNotice(false)}:undefined} onOpenAsset={panel==="register"&&snapshot.scope.scope==="assets"?id=>{setOpenAsset(id);setCustodyNotice(false)}:undefined} initialSearch={panel==="register"?scanSearch:""}/>:null}
   {panel==="operations"?<><p className="text-sm opacity-80">Los productos controlados por lotes piden elegir o registrar un lote; las cantidades aceptan decimales según la unidad del producto.</p><InventoryOperationsForms key={snapshot.scope.scope+":"+snapshot.location.id} allowedCommands={snapshot.allowedCommands} choices={snapshot.choices} submitCommand={async(command,requestId)=>{setSubmitting(true);try{return await workspace.submit(snapshot.scope.scope,snapshot.location.id,command,requestId)}finally{setSubmitting(false)}}} renderCommand={kind=>kind==="stock"?<InventoryStockMovement rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} locationId={snapshot.location.id} products={snapshot.products} submitCommand={async(command,requestId)=>{setSubmitting(true);try{return await workspace.submit(snapshot.scope.scope,snapshot.location.id,command,requestId)}finally{setSubmitting(false)}}}/>:null}/><button type="button" className="rounded-xl border px-3 py-2 text-sm" disabled={submitting} onClick={()=>setRefresh(v=>v+1)}>Actualizar datos</button>{snapshot.location.can_operate?<InventoryCsvImport rpc={rpc} organizationId={organizationId}/>:null}<InventoryExportPanel rpc={rpc} organizationId={organizationId} locations={snapshot.scope.locations.map(l=>({id:l.id,name:l.name}))} categories={(snapshot.choices.category??[]).map(c=>({id:c.value,name:c.label}))}/></>:null}
   {panel==="transfers"||panel==="counts"?<InventoryFlowPanel rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} location={snapshot.location} locations={snapshot.scope.locations} kind={panel} onBusy={setSubmitting}/>:null}
   {panel==="people"&&snapshot.scope.scope==="assets"?<InventoryPeoplePanel key={snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id}/>:null}
   {panel==="labels"?<InventoryLabels key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope}/>:null}
   {panel==="scan"?<InventoryScanner organizationId={organizationId} allowAsset={snapshot.scope.scope==="assets"} cameraHref={"/inventario?"+new URLSearchParams({empresa:organizationId,escanear:"1",alcance:snapshot.scope.scope,ubicacion:snapshot.location.id}).toString()} onAsset={id=>{setPanel("register");setOpenAsset(id)}} onSearch={term=>{setScanSearch(term);setPanel("register")}}/>:null}
   {panel==="purchasing"?<InventoryPurchasing key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} scope={snapshot.scope.scope} location={snapshot.location} products={snapshot.products} suppliers={snapshot.choices.supplier??[]} canSetup={snapshot.scope.can_setup} onBusy={setSubmitting}/>:null}
   {panel==="followup"?<InventoryFollowUp key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope} onBusy={setSubmitting} onOpenAsset={snapshot.scope.scope==="assets"?id=>{setPanel("register");setOpenAsset(id)}:undefined}/>:null}
   {panel==="patrimonial"?<InventoryPatrimonialAudit key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} onBusy={setSubmitting}/>:null}
   {panel==="offline"?<><InventoryOfflineStatus drafts={drafts} summary={offlineSummary} online={online} syncing={syncingDrafts} onSync={()=>void syncDrafts()} onResolve={(id,choice)=>void resolveDraft(id,choice)} onDelete={id=>void deleteDraft(id)} onEdit={editDraft}/>{offlineNotice?<p role="status" className="text-sm">{offlineNotice}</p>:null}</>:null}
   {panel==="kits"?<InventoryKits kits={kits} productions={productions} products={snapshot.products.map(p=>({value:p.value,label:p.label,unitScale:p.unitScale,tracksLots:p.tracksLots}))} balances={kitBalances} locationId={snapshot.location.id} busy={kitBusy} onCreateKit={createKit} onProduce={produceKit} onReverse={reverseKitProduction}/>:null}
   {panel==="intelligence"?<><InventoryIntelligencePanel model={alertsModel??snapshot.intelligence} onLoadMoreAlerts={loadMoreAlerts} loadingMoreAlerts={loadingMoreAlerts} alertsError={alertsError}/><InventoryReplenishment key={snapshot.scope.scope+":"+snapshot.location.id} rpc={rpc} organizationId={organizationId} locationId={snapshot.location.id} scope={snapshot.scope.scope}/></>:null}
  </>:null}
 </section>;
}
export function InventoryWorkspace(props:Props){return <InventoryWorkspaceBody key={props.organizationId} {...props}/>}
