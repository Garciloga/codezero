import {buildDashboard} from "./dashboard.mjs";
import {summarizeInventoryInsights} from "./intelligence.mjs";
import {createInventoryTransport} from "./transport.mjs";
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function parseWorkspace(data,org){
 if(!isId(org)||!data||data.organization_id!==org||!Array.isArray(data.scopes)||data.scopes.length>2)throw Error("Configuración de inventario inválida.");
 const seen=new Set();
 const scopes=data.scopes.map(s=>{
  if(!s||!["assets","operations"].includes(s.scope)||seen.has(s.scope)||typeof s.can_setup!=="boolean"||!Array.isArray(s.locations))throw Error("Módulo inválido.");
  seen.add(s.scope);const ids=new Set();
  const locations=s.locations.map(l=>{
   if(!l||!isId(l.id)||!isId(l.branch_id)||ids.has(l.id)||typeof l.name!=="string"||!l.name.trim()||["can_operate","can_approve","can_view_cost"].some(k=>typeof l[k]!=="boolean"))throw Error("Ubicación inválida.");
   ids.add(l.id);return l;
  });return {...s,locations};
 });return {organization_id:org,scopes};
}
function availableCommands(scope,location){
 if(!location?.can_operate)return [];
 const commands=["stock"];
 if(scope.scope==="assets")commands.push("asset","attach","detach");
 if(scope.can_setup)commands.push("product","supplier","contact");
 if(location.can_view_cost)commands.push("purchase");
 return commands;
}
const catalogKinds=["category","product","supplier","asset"];
function productDetails(items){
 return items.filter(p=>typeof p.details.tracks_lots==="boolean"&&Number.isInteger(p.details.unit_scale)&&p.details.unit_scale>=0&&p.details.unit_scale<=6)
  .map(p=>({value:p.value,label:p.label,tracksLots:p.details.tracks_lots,unitScale:p.details.unit_scale}));
}
function createInventoryWorkspace(rpc,org){
 if(typeof rpc!=="function"||!isId(org))throw Error("Configuración inválida.");
 const transport=createInventoryTransport(rpc,org);
 // Company alert horizon from settings; falls back to 30 days if unavailable.
 async function expiryDays(scopeId){try{const r=await rpc("inventory_settings_read",{p_org:org,p_scope:scopeId,p_kind:"parameters",p_location:null});const d=r?.data?.expiry_alert_days;return Number.isInteger(d)&&d>=1&&d<=90?d:30}catch{return 30}}
 async function context(){const {data,error}=await rpc("inventory_workspace",{p_org:org});if(error)throw Error("No se pudo consultar el acceso al inventario.");return parseWorkspace(data,org);}
 async function load(scopeId,locationId){
  const access=await context(),scope=access.scopes.find(s=>s.scope===scopeId),location=scope?.locations.find(l=>l.id===locationId);
  if(!scope||!location)throw Error("La ubicación ya no está autorizada.");
  const allowedCommands=availableCommands(scope,location);
  const [rows,insight,categories,products,suppliers,assets]=await Promise.all([
   transport.loadDashboard(scopeId),
   expiryDays(scopeId).then(days=>rpc("inventory_insights",{p_org:org,p_location:locationId,p_scope:scopeId,p_expiry_days:days})),
   transport.lookup(locationId,scopeId,"category",{limit:100}),
   transport.lookup(locationId,scopeId,"product",{limit:100}),
   transport.lookup(locationId,scopeId,"supplier",{limit:100}),
   scopeId==="assets"&&location.can_operate?transport.lookup(locationId,scopeId,"asset",{limit:100}):null
  ]);
  if(insight.error)throw Error("No se pudo cargar la inteligencia operativa.");
  const model=buildDashboard(scopeId,rows);
  if(model.locations.some(l=>!scope.locations.some(x=>x.id===l.id)))throw Error("El acceso cambió. Actualiza el inventario.");
  const choices={location:[{value:location.id,label:location.name}],category:categories.items,asset:assets?.items??[],product:products.items.map(p=>({value:p.value,label:p.label})),supplier:suppliers.items,currency:[{value:"MXN",label:"MXN"},{value:"USD",label:"USD"},{value:"EUR",label:"EUR"}]};
  const catalogCursors={category:categories.nextCursor,product:products.nextCursor,supplier:suppliers.nextCursor,asset:assets?.nextCursor??null};
  return {access,scope,location,model,products:productDetails(products.items),intelligence:summarizeInventoryInsights(insight.data,scopeId,locationId),allowedCommands,choices,catalogCursors,limitedCatalogs:Object.values(catalogCursors).some(Boolean)};
 }
 async function moreCatalogs(snapshot){
  const {location,scope,choices,products,catalogCursors}=snapshot;
  const updatedChoices={...choices};
  const updatedCursors={...catalogCursors};
  let updatedProducts=products;
  await Promise.all(catalogKinds.map(async kind=>{
   const after=catalogCursors[kind];
   if(!after)return;
   const {items,nextCursor}=await transport.lookup(location.id,scope.scope,kind,{after,limit:100});
   updatedChoices[kind]=[...choices[kind],...items];
   updatedCursors[kind]=nextCursor;
   if(kind==="product")updatedProducts=[...products,...productDetails(items)];
  }));
  return {...snapshot,choices:updatedChoices,products:updatedProducts,catalogCursors:updatedCursors,limitedCatalogs:Object.values(updatedCursors).some(Boolean)};
 }
 async function submit(scopeId,locationId,command,requestId){
  const access=await context(),scope=access.scopes.find(s=>s.scope===scopeId),location=scope?.locations.find(l=>l.id===locationId);
  if(!scope||!location||!availableCommands(scope,location).includes(command.kind))return {ok:false,message:"La operación ya no está autorizada."};
  if("location_id" in command.fields&&command.fields.location_id!==locationId)return {ok:false,message:"Selecciona la ubicación activa."};
  return transport.submitCommand(command,requestId);
 }
 return {context,load,moreCatalogs,submit,expiryDays};
}
export {parseWorkspace,availableCommands,createInventoryWorkspace};
