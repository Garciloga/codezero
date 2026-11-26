// Asset and stock lifecycle commands on existing server RPCs. The server authorizes and validates every call.
// Best-effort DLQ: a server-rejected submit is recorded via recordFailedSubmit
// (Bloque 3, Frente 8); the original error is never hidden and the retry
// mechanism (request_id receipts) is untouched.
import {recordFailedSubmit} from "./command-failures.mjs";
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text=(v,max,label)=>{const t=typeof v==="string"?v.trim():"";if(!t||t.length>max)throw Error(label+" (máximo "+max+" caracteres).");return t};
const MAINTENANCE=["preventive","corrective","warranty","inspection"];
const OUTCOME_CONDITIONS=["new","good","fair","damaged"];
const DISPOSITIONS=["recycle","dispose","donate","sell","loss","other"];
const KINDS=new Set(["maintenance_schedule","maintenance_start","maintenance_complete","maintenance_cancel","retirement_request","retirement_approve","retirement_reject","retirement_cancel","reserve","release","fulfill","incident_resolve"]);
function buildLifecycleCommand(kind,input){
 if(!KINDS.has(kind)||!input||typeof input!=="object")throw Error("Operación no disponible.");
 switch(kind){
  case "maintenance_schedule":{
   if(!isId(input.asset_id)||!isId(input.responsible_id))throw Error("Selecciona el equipo y la persona responsable.");
   if(!MAINTENANCE.includes(input.kind))throw Error("Selecciona el tipo de mantenimiento.");
   const at=Date.parse(input.scheduled_at);if(!Number.isFinite(at))throw Error("Selecciona la fecha programada.");
   const f={asset_id:input.asset_id,responsible_id:input.responsible_id,kind:input.kind,scheduled_at:new Date(at).toISOString(),description:text(input.description,500,"Describe el trabajo")};
   if(input.supplier_id){if(!isId(input.supplier_id))throw Error("Proveedor inválido.");f.supplier_id=input.supplier_id}
   return {kind,fields:f};
  }
  case "maintenance_start":case "maintenance_cancel":
   if(!isId(input.job_id))throw Error("Trabajo inválido.");return {kind,fields:{job_id:input.job_id,reason:text(input.reason,500,"Indica un motivo")}};
  case "maintenance_complete":
   if(!isId(input.job_id))throw Error("Trabajo inválido.");if(!OUTCOME_CONDITIONS.includes(input.condition))throw Error("Selecciona la condición final del equipo.");
   return {kind,fields:{job_id:input.job_id,outcome:text(input.outcome,500,"Describe el resultado"),condition:input.condition}};
  case "retirement_request":
   if(!isId(input.asset_id))throw Error("Equipo inválido.");if(!DISPOSITIONS.includes(input.disposition))throw Error("Selecciona el destino de la baja.");
   return {kind,fields:{asset_id:input.asset_id,disposition:input.disposition,reason:text(input.reason,500,"Indica el motivo de la baja")}};
  case "retirement_approve":case "retirement_reject":case "retirement_cancel":
   if(!isId(input.retirement_id))throw Error("Solicitud inválida.");return {kind,fields:{retirement_id:input.retirement_id,reason:text(input.reason,500,"Indica el motivo de la decisión")}};
  case "incident_resolve":
   if(!isId(input.incident_id))throw Error("Incidencia inválida.");return {kind,fields:{incident_id:input.incident_id,resolution:text(input.reason,1000,"Describe cómo se atendió")}};
  case "reserve":{
   if(!isId(input.product_id)||!isId(input.location_id))throw Error("Selecciona el producto.");
   if(!Number.isSafeInteger(input.quantity)||input.quantity<1)throw Error("Cantidad inválida.");
   const f={product_id:input.product_id,location_id:input.location_id,quantity:input.quantity,reason:text(input.reason,500,"Indica el motivo")};
   if(input.lot_id){if(!isId(input.lot_id))throw Error("Lote inválido.");f.lot_id=input.lot_id}
   return {kind,fields:f};
  }
  default:
   if(!isId(input.reservation_id))throw Error("Reserva inválida.");if(!Number.isSafeInteger(input.quantity)||input.quantity<1)throw Error("Cantidad inválida.");
   return {kind,fields:{reservation_id:input.reservation_id,quantity:input.quantity,reason:text(input.reason,500,"Indica el motivo")}};
 }
}
const ERRORS={"42501":"No tienes permiso para esta acción. Las bajas deben aprobarse por una persona distinta de quien las solicitó.","23514":"El estado cambió o la operación no cumple las reglas de inventario. Actualiza antes de reintentar.","40001":"Otra persona modificó el registro. Actualiza antes de reintentar.","22023":"Solicitud inválida o en conflicto con un envío anterior.","23505":"Ya existe una solicitud activa para este registro."};
async function submitLifecycle(rpc,org,command,requestId){
 if(typeof rpc!=="function"||!isId(org)||!isId(requestId)||!command||!KINDS.has(command.kind))return {ok:false,message:"Solicitud inválida."};
 const {data,error}=command.kind==="incident_resolve"?await rpc("inventory_incident_resolve",{p_org:org,p_request:requestId,p_fields:command.fields}):await rpc("inventory_submit",{p_org:org,p_request:requestId,p_kind:command.kind,p_fields:command.fields});
 if(error){await recordFailedSubmit(rpc,org,{requestId,commandKind:command.kind,payload:command.fields,error});return {ok:false,message:ERRORS[error.code]??"No se pudo confirmar la operación. Reintenta sin cambiar los datos."};}
 if(data?.ok!==true||!isId(data.event_id)){await recordFailedSubmit(rpc,org,{requestId,commandKind:command.kind,payload:command.fields,error:{code:"unknown",message:"El servidor no confirmó la operación."}});return {ok:false,message:"El servidor no confirmó la operación."};}
 return {ok:true,eventId:data.event_id,referenceId:isId(data.reference_id)?data.reference_id:null};
}
async function readIncidents(rpc,org,location,after=null,search=""){
 if(!isId(org)||(location!==null&&!isId(location))||(after!==null&&!isId(after))||typeof search!=="string"||search.length>100)throw Error("Consulta inválida.");
 const {data,error}=await rpc("inventory_incident_page",{p_org:org,p_location:location,p_mine:location===null,p_after:after,p_search:search.trim(),p_limit:50});
 if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar estas incidencias.":"No se pudieron cargar las incidencias.");
 if(!Array.isArray(data?.items)||data.items.length>50||data.items.some(row=>!row||!isId(row.id))
  ||(data.next_cursor!==null&&(!isId(data.next_cursor)||data.items.at(-1)?.id!==data.next_cursor)))throw Error("Respuesta inválida.");
 return {items:data.items,nextCursor:data.next_cursor};
}
async function readQueue(rpc,org,location,scope,kind,after=null,search=""){
 if(!isId(org)||!isId(location)||(after!==null&&!isId(after)))throw Error("Consulta inválida.");
 if(kind==="incidents")return readIncidents(rpc,org,location,after,search);
 const admin=kind==="warranties"||kind==="retirements";
 if(!admin&&!["maintenance","loans","reservations"].includes(kind))throw Error("Consulta inválida.");
 const {data,error}=admin?await rpc("inventory_asset_admin_read",{p_org:org,p_location:location,p_kind:kind,p_after:after,p_limit:50}):await rpc("inventory_lifecycle_read",{p_org:org,p_location:location,p_scope:scope,p_kind:kind,p_after:after,p_limit:50});
 if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar esta lista.":"No se pudo cargar la lista.");
 if(!Array.isArray(data)||data.length>50||data.some(r=>!r||!isId(r.id)))throw Error("Respuesta inválida.");
 return {items:data,nextCursor:data.length===50?data[data.length-1].id:null};
}
export {buildLifecycleCommand,submitLifecycle,readIncidents,readQueue,MAINTENANCE,OUTCOME_CONDITIONS,DISPOSITIONS};
