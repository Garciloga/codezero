// Pass a bound authenticated Supabase RPC client; no service-role credentials.
// Best-effort DLQ: a server-rejected submit is recorded via recordFailedSubmit
// (Bloque 3, Frente 8); the original error is never hidden and the retry
// mechanism (request_id receipts) is untouched.
import {recordFailedSubmit} from "./command-failures.mjs";
function createInventoryTransport(rpc,organizationId){
 const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(typeof rpc!=="function"||!isId(organizationId))throw new Error("Invalid inventory transport");
 return {
 async submitCommand(command,requestId){
  if(!command||!["stock","assign","return","asset","product","supplier","contact","attach","detach","purchase","purchase_submit","purchase_approve","purchase_cancel","purchase_receive"].includes(command.kind))return {ok:false,message:"Esta operación todavía no está disponible."};
  if(!isId(requestId))return {ok:false,message:"Identificador de solicitud inválido."};
  const {data,error}=await rpc("inventory_submit",{p_org:organizationId,p_request:requestId,p_kind:command.kind,p_fields:command.fields});
  if(error){await recordFailedSubmit(rpc,organizationId,{requestId,commandKind:command.kind,payload:command.fields,error});const messages={"42501":"No tienes permiso para esta operación.","23514":"La operación no cumple las reglas de inventario. Actualiza las existencias o la ficha del activo.","22023":"Solicitud inválida o en conflicto."};return {ok:false,message:messages[error.code]??"No se pudo confirmar la operación. Reintenta sin cambiar los datos."};}
  if(data?.ok!==true||typeof data.event_id!=="string"||!data.event_id){await recordFailedSubmit(rpc,organizationId,{requestId,commandKind:command.kind,payload:command.fields,error:{code:"unknown",message:"El servidor no confirmó la operación."}});return {ok:false,message:"El servidor no confirmó la operación."};}
  if(command.kind.startsWith("purchase")){
   if(!isId(data.order_id)||(command.kind==="purchase"&&!isId(data.line_id))){await recordFailedSubmit(rpc,organizationId,{requestId,commandKind:command.kind,payload:command.fields,error:{code:"unknown",message:"El servidor no confirmó la orden."}});return {ok:false,message:"El servidor no confirmó la orden."};}
   return {ok:true,orderId:data.order_id,lineId:isId(data.line_id)?data.line_id:null};
  }
  return {ok:true};
 },
 async loadDashboard(scope){
  if(!["assets","operations"].includes(scope))throw new Error("Invalid inventory scope");
  const {data,error}=await rpc("inventory_dashboard",{p_org:organizationId,p_scope:scope});
  if(error||!Array.isArray(data))throw new Error("No se pudo cargar el inventario.");
  return data;
 },
 async lookup(locationId,scope,kind,{after=null,limit=50}={}){
  if(!isId(locationId)||!["assets","operations"].includes(scope)||!["product","category","supplier","asset","order","order_history","order_receiving"].includes(kind)||!Number.isInteger(limit)||limit<1||limit>100||(after!==null&&!isId(after)))throw Error("Consulta de catálogo inválida.");
  const {data,error}=await rpc("inventory_lookup",{p_org:organizationId,p_location:locationId,p_scope:scope,p_kind:kind,p_after:after,p_limit:limit});
  if(error||!Array.isArray(data)||data.length>limit||data.some(r=>!r||!isId(r.id)||typeof r.label!=="string"||!r.details||typeof r.details!=="object"||Array.isArray(r.details)))throw Error("No se pudo cargar el catálogo.");
  return {items:data.map(r=>({value:r.id,label:r.label,details:r.details})),nextCursor:data.length===limit?data[data.length-1].id:null};
 }
 };
}
export {createInventoryTransport};
