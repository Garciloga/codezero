// Auditoría patrimonial avanzada de Inventory 360° (Frente 3, Bloque 3, ronda 2).
// Modelo puro: máquina de estados de la sesión, clasificación de líneas,
// valor histórico y depreciación estimada opcional, y construcción de comandos
// para el RPC inventory_patrimonial_audit. La persistencia y la autorización
// viven en el servidor (supabase/migrations/*_inventory_360_patrimonial_audit.sql).
// Los conteos de existencias NO se duplican: se reutilizan las sesiones de
// conteo ciego existentes (inventory_count_sessions) mediante attach_count.
// La depreciación es una estimación opcional y configurable; no es contabilidad
// oficial y no fija precios comerciales.
// Best-effort DLQ: un submit rechazado por el servidor se registra con
// recordFailedSubmit (Frente 8); el error original nunca se oculta.
import {recordFailedSubmit} from "./command-failures.mjs";
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text=(v,max,label)=>{const t=typeof v==="string"?v.trim():"";if(!t||t.length>max)throw Error(label+" (máximo "+max+" caracteres).");return t};
const AUDIT_STATUSES=["draft","open","counting","reconciling","closed","cancelled"];
const VALUATION_METHODS=["none","straight_line"];
const LINE_KINDS=["asset","stock"];
const DISPOSITIONS=["pending","match","missing","surplus","unused","damaged"];
const CONDITIONS=["new","good","fair","damaged","lost","maintenance"];
// Transiciones permitidas de la sesión. El cierre exige aprobador distinto de
// quien planificó (segregación de funciones); eso lo verifica el servidor.
const TRANSITIONS={draft:["open","cancelled"],open:["counting","cancelled"],counting:["reconciling","cancelled"],reconciling:["closed"],closed:[],cancelled:[]};
function nextAuditStatus(current,target){
 if(!AUDIT_STATUSES.includes(current)||!AUDIT_STATUSES.includes(target))throw Error("Estado de auditoría inválido.");
 if(!TRANSITIONS[current].includes(target))throw Error("La auditoría no puede pasar de "+current+" a "+target+".");
 return target;
}
function fullMonthsBetween(from,to){
 const a=new Date(from),b=new Date(to);
 if(!Number.isFinite(a.getTime())||!Number.isFinite(b.getTime()))throw Error("Fecha inválida.");
 if(b<a)throw Error("La fecha de referencia es anterior a la adquisición.");
 let months=(b.getUTCFullYear()-a.getUTCFullYear())*12+(b.getUTCMonth()-a.getUTCMonth());
 if(b.getUTCDate()<a.getUTCDate())months-=1;
 return Math.max(0,months);
}
// Depreciación lineal estimada. Devuelve null cuando no hay método, costo,
// fecha de adquisición o vida útil (valoración desactivada para esa auditoría).
// Nunca baja del residual. Costos en unidades menores (centavos) con moneda
// aparte; no convierte monedas.
function estimateDepreciation(input){
 if(!input||typeof input!=="object")throw Error("Datos de valoración inválidos.");
 const method=input.valuation_method??input.method??"none";
 if(!VALUATION_METHODS.includes(method))throw Error("Método de valoración inválido.");
 if(method==="none")return null;
 const cost=input.historic_cost_minor??input.cost_minor;
 if(cost===null||cost===undefined)return null;
 if(!Number.isSafeInteger(cost)||cost<0)throw Error("Costo histórico inválido.");
 const life=input.useful_life_months;
 if(!Number.isSafeInteger(life)||life<1||life>600)throw Error("Vida útil inválida (1 a 600 meses).");
 const residual=input.residual_minor??0;
 if(!Number.isSafeInteger(residual)||residual<0||residual>cost)throw Error("Valor residual inválido.");
 if(!input.acquired_on)throw Error("Falta la fecha de adquisición para estimar la depreciación.");
 const asOf=input.as_of??new Date().toISOString().slice(0,10);
 const months=Math.min(fullMonthsBetween(input.acquired_on,asOf),life);
 const depreciable=cost-residual;
 const depreciated=Math.min(depreciable,Math.floor(depreciable*months/life));
 return {method,historic_cost_minor:cost,estimated_value_minor:cost-depreciated,depreciated_minor:depreciated,months_elapsed:months,useful_life_months:life,residual_minor:residual};
}
// Clasificación de una línea de activo a partir de lo esperado (foto de
// custodia al abrir la sesión) y lo contado físicamente.
function classifyAssetLine(line){
 if(!line||typeof line!=="object")throw Error("Línea de auditoría inválida.");
 if(line.kind!=="asset")throw Error("La clasificación de activo solo aplica a líneas de activo.");
 if(line.counted_status===null||line.counted_status===undefined)return "pending";
 if(!CONDITIONS.includes(line.counted_status))throw Error("Condición contada inválida.");
 if(line.counted_status==="lost")return "missing";
 if(line.counted_status==="damaged")return "damaged";
 if(line.counted_status===line.expected_status)return "match";
 return "match";
}
// Clasificación de una línea de existencias a partir del conteo ciego aprobado.
function classifyStockLine(line){
 if(!line||typeof line!=="object")throw Error("Línea de auditoría inválida.");
 if(line.kind!=="stock")throw Error("La clasificación de existencias solo aplica a líneas de existencias.");
 if(line.counted_quantity===null||line.counted_quantity===undefined)return "pending";
 if(!Number.isSafeInteger(line.counted_quantity)||line.counted_quantity<0)throw Error("Cantidad contada inválida.");
 if(!Number.isSafeInteger(line.expected_quantity)||line.expected_quantity<0)throw Error("Cantidad esperada inválida.");
 if(line.counted_quantity===line.expected_quantity)return "match";
 return line.counted_quantity<line.expected_quantity?"missing":"surplus";
}
// Regla de "activo sin uso": en resguardo, sin ningún evento de custodia ni
// movimiento registrado desde el corte, y sin incidencia abierta. El corte
// (días) lo elige quien consulta; el servidor aplica la misma regla.
function isUnusedAsset(asset,cutoffDays,now=new Date()){
 if(!asset||typeof asset!=="object")throw Error("Activo inválido.");
 if(!Number.isSafeInteger(cutoffDays)||cutoffDays<1||cutoffDays>3650)throw Error("Corte de inactividad inválido (1 a 3650 días).");
 if(asset.status!=="stored")return false;
 if(asset.has_open_incident===true)return false;
 if(!asset.last_event_at)return true;
 const last=Date.parse(asset.last_event_at);
 if(!Number.isFinite(last))throw Error("Fecha del último evento inválida.");
 const nowMs=now instanceof Date?now.getTime():Date.parse(now);
 return nowMs-last>=cutoffDays*24*60*60*1000;
}
function buildUnusedReport(assets,cutoffDays,now=new Date()){
 if(!Array.isArray(assets))throw Error("Lista de activos inválida.");
 return assets.filter(a=>isUnusedAsset(a,cutoffDays,now));
}
const KINDS=new Set(["plan","open","start_counting","attach_count","record_line","submit_reconciliation","close","cancel"]);
function buildPatrimonialAuditCommand(kind,input){
 if(!KINDS.has(kind)||!input||typeof input!=="object")throw Error("Operación de auditoría no disponible.");
 switch(kind){
  case "plan":{
   if(!isId(input.location_id))throw Error("Selecciona la ubicación de la auditoría.");
   if(input.custodian_id!==undefined&&input.custodian_id!==null&&!isId(input.custodian_id))throw Error("Custodio inválido.");
   const method=input.valuation_method??"none";
   if(!VALUATION_METHODS.includes(method))throw Error("Método de valoración inválido.");
   const f={location_id:input.location_id,title:text(input.title,160,"Escribe un título para la auditoría"),reason:text(input.reason,500,"Indica el motivo de la auditoría"),valuation_method:method};
   if(input.custodian_id)f.custodian_id=input.custodian_id;
   if(method==="straight_line"){
    if(!Number.isSafeInteger(input.useful_life_months)||input.useful_life_months<1||input.useful_life_months>600)throw Error("Indica la vida útil en meses (1 a 600).");
    f.useful_life_months=input.useful_life_months;
    if(input.residual_minor!==undefined&&input.residual_minor!==null){if(!Number.isSafeInteger(input.residual_minor)||input.residual_minor<0)throw Error("Valor residual inválido.");f.residual_minor=input.residual_minor}
   }
   return {kind,fields:f};
  }
  case "open":case "start_counting":case "submit_reconciliation":case "close":case "cancel":{
   if(!isId(input.audit_id))throw Error("Auditoría inválida.");
   const f={audit_id:input.audit_id};
   if(kind==="close"||kind==="cancel")f.reason=text(input.reason,500,"Indica el motivo del cierre o la cancelación");
   return {kind,fields:f};
  }
  case "attach_count":{
   if(!isId(input.audit_id)||!isId(input.session_id))throw Error("Auditoría o sesión de conteo inválida.");
   return {kind,fields:{audit_id:input.audit_id,session_id:input.session_id}};
  }
  case "record_line":{
   if(!isId(input.audit_id)||!isId(input.line_id))throw Error("Línea de auditoría inválida.");
   const f={audit_id:input.audit_id,line_id:input.line_id};
   if(input.counted_status!==undefined&&input.counted_status!==null){if(!CONDITIONS.includes(input.counted_status))throw Error("Condición contada inválida.");f.counted_status=input.counted_status}
   if(input.note!==undefined&&input.note!==null)f.note=text(input.note,500,"Nota");
   if(Object.keys(f).length<3)throw Error("Indica la condición contada o una nota.");
   return {kind,fields:f};
  }
  default:throw Error("Operación de auditoría no disponible.");
 }
}
const ERRORS={"42501":"No tienes permiso para esta acción de auditoría. El cierre debe aprobarlo una persona distinta de quien planificó.","23514":"El estado cambió o la operación no cumple las reglas de la auditoría. Actualiza antes de reintentar.","40001":"Otra persona modificó la auditoría. Actualiza antes de reintentar.","22023":"Solicitud inválida o en conflicto con un envío anterior.","23505":"Ya existe una línea para ese activo o conteo en esta auditoría."};
async function submitPatrimonialAudit(rpc,org,command,requestId){
 if(typeof rpc!=="function"||!isId(org)||!isId(requestId)||!command||!KINDS.has(command.kind))return {ok:false,message:"Solicitud inválida."};
 const {data,error}=await rpc("inventory_patrimonial_audit",{p_org:org,p_request:requestId,p_kind:command.kind,p_fields:command.fields});
 if(error){await recordFailedSubmit(rpc,org,{requestId,commandKind:"patrimonial_audit:"+command.kind,payload:command.fields,error});return {ok:false,message:ERRORS[error.code]??"No se pudo confirmar la auditoría. Reintenta sin cambiar los datos."};}
 if(data?.ok!==true||!isId(data.audit_id)){await recordFailedSubmit(rpc,org,{requestId,commandKind:"patrimonial_audit:"+command.kind,payload:command.fields,error:{code:"unknown",message:"El servidor no confirmó la auditoría."}});return {ok:false,message:"El servidor no confirmó la auditoría."};}
 return {ok:true,auditId:data.audit_id,eventId:isId(data.event_id)?data.event_id:null};
}
const validatePage=(data,limit)=>{
 if(!data||!Array.isArray(data.items)||data.items.length>limit||data.items.some(r=>!r||!isId(r.id))||(data.next_cursor!==null&&data.next_cursor!==undefined&&(!isId(data.next_cursor)||data.items.at(-1)?.id!==data.next_cursor)))throw Error("Respuesta inválida.");
 return {items:data.items,nextCursor:data.next_cursor??null};
};
async function readAuditPage(rpc,org,locationId,{status=null,after=null,limit=50}={}){
 if(typeof rpc!=="function"||!isId(org)||!isId(locationId)||(status!==null&&!AUDIT_STATUSES.includes(status))||(after!==null&&!isId(after))||!Number.isInteger(limit)||limit<1||limit>50)throw Error("Consulta de auditorías inválida.");
 const {data,error}=await rpc("inventory_patrimonial_audit_page",{p_org:org,p_location:locationId,p_status:status,p_after:after,p_limit:limit});
 if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar estas auditorías.":"No se pudieron cargar las auditorías.");
 return validatePage(data,limit);
}
async function readAuditDetail(rpc,org,auditId,after=null,limit=50){
 if(typeof rpc!=="function"||!isId(org)||!isId(auditId)||(after!==null&&!isId(after))||!Number.isInteger(limit)||limit<1||limit>50)throw Error("Consulta de auditoría inválida.");
 const {data,error}=await rpc("inventory_patrimonial_audit_read",{p_org:org,p_audit:auditId,p_after:after,p_limit:limit});
 if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar esta auditoría.":"No se pudo cargar la auditoría.");
 if(!data||!data.audit||!isId(data.audit.id)||!Array.isArray(data.lines))throw Error("Respuesta inválida.");
 const page=validatePage({items:data.lines,next_cursor:data.next_cursor??null},limit);
 return {audit:data.audit,lines:page.items,nextCursor:page.nextCursor,summary:data.summary??null};
}
async function readUnusedAssets(rpc,org,locationId,cutoffDays=90,after=null,limit=50){
 if(typeof rpc!=="function"||!isId(org)||!isId(locationId)||!Number.isSafeInteger(cutoffDays)||cutoffDays<1||cutoffDays>3650||(after!==null&&!isId(after))||!Number.isInteger(limit)||limit<1||limit>50)throw Error("Consulta de activos sin uso inválida.");
 const {data,error}=await rpc("inventory_patrimonial_audit_unused",{p_org:org,p_location:locationId,p_cutoff_days:cutoffDays,p_after:after,p_limit:limit});
 if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar estos activos.":"No se pudieron cargar los activos sin uso.");
 return validatePage(data,limit);
}
export {AUDIT_STATUSES,VALUATION_METHODS,DISPOSITIONS,CONDITIONS,nextAuditStatus,estimateDepreciation,classifyAssetLine,classifyStockLine,isUnusedAsset,buildUnusedReport,buildPatrimonialAuditCommand,submitPatrimonialAudit,readAuditPage,readAuditDetail,readUnusedAssets};
