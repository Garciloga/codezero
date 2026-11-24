// Pass a bound authenticated Supabase RPC client; no service-role credentials.
function createInventoryTransport(rpc,organizationId){
 if(typeof rpc!=="function"||typeof organizationId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(organizationId))throw new Error("Invalid inventory transport");
 return {
 async submitCommand(command,requestId){
  if(!command||!["stock","assign","return","asset","product","supplier","contact","attach","detach"].includes(command.kind))return {ok:false,message:"Esta operación todavía no está disponible."};
  if(typeof requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))return {ok:false,message:"Identificador de solicitud inválido."};
  const {data,error}=await rpc("inventory_submit",{p_org:organizationId,p_request:requestId,p_kind:command.kind,p_fields:command.fields});
  if(error){const messages={"42501":"No tienes permiso para esta operación.","23514":"La operación no cumple las reglas de inventario. Actualiza las existencias o la ficha del activo.","22023":"Solicitud inválida o en conflicto."};return {ok:false,message:messages[error.code]??"No se pudo confirmar la operación. Reintenta sin cambiar los datos."};}
  if(data?.ok!==true||typeof data.event_id!=="string"||!data.event_id)return {ok:false,message:"El servidor no confirmó la operación."};
  return {ok:true};
 },
 async loadDashboard(scope){
  if(!["assets","operations"].includes(scope))throw new Error("Invalid inventory scope");
  const {data,error}=await rpc("inventory_dashboard",{p_org:organizationId,p_scope:scope});
  if(error||!Array.isArray(data))throw new Error("No se pudo cargar el inventario.");
  return data;
 }
 };
}
export {createInventoryTransport};
