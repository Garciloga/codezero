// Authenticated transfer and physical count adapter.
function createInventoryFlowTransport(rpc,org){
 const id=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(typeof rpc!=="function"||!id(org))throw Error("Configuración inválida.");
 return {
 async read(location,scope,kind,{after=null,limit=50}={}){
 if(!id(location)||!["assets","operations"].includes(scope)||!["transfers","counts"].includes(kind)||!Number.isInteger(limit)||limit<1||limit>100||(after!==null&&!id(after)))throw Error("Consulta inválida.");
 const {data,error}=await rpc("inventory_flow_read",{p_org:org,p_location:location,p_scope:scope,p_kind:kind,p_after:after,p_limit:limit});
 const statuses=kind==="transfers"?["in_transit","partial","received"]:["open","submitted","approved","cancelled"];
 if(error||!Array.isArray(data)||data.length>limit||data.some(x=>!x||!id(x.id)||!statuses.includes(x.status)))throw Error("No se pudo cargar la bandeja.");
 return {items:data,nextCursor:data.length===limit?data.at(-1).id:null};
 },
 async submit(kind,fields,requestId){
 if(!["dispatch","transfer_receive","count_open","count_submit","count_approve","count_cancel"].includes(kind)||!id(requestId)||!fields||typeof fields!=="object"||Array.isArray(fields))throw Error("Solicitud inválida.");
 const {data,error}=await rpc("inventory_submit",{p_org:org,p_request:requestId,p_kind:kind,p_fields:fields});
 if(error)return {ok:false,message:error.code==="42501"?"No tienes autorización.":error.code==="23514"?"Operación rechazada. Revisa el estado y, si cambió el inventario, realiza otro conteo.":"No se pudo confirmar la operación."};
 if(data?.ok!==true||!id(data.reference_id))return {ok:false,message:"El servidor no confirmó la operación."};
 return {ok:true,referenceId:data.reference_id};
 }
 };
}
export {createInventoryFlowTransport};
