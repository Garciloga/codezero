// Licensed administrative setup adapter; backend enforces authorization.
function createInventorySetupTransport(rpc,organizationId,scope){
 const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(typeof rpc!=="function"||!isId(organizationId)||!["assets","operations"].includes(scope))throw Error("Configuración inválida.");
 return {
 async read(kind,{after=null,limit=50}={}){
  if(!["branches","locations","members","categories"].includes(kind)||!Number.isInteger(limit)||limit<1||limit>100||(after!==null&&!isId(after)))throw Error("Consulta inválida.");
  const {data,error}=await rpc("inventory_setup_read",{p_org:organizationId,p_scope:scope,p_kind:kind,p_after:after,p_limit:limit});
  if(error||!Array.isArray(data)||data.length>limit||data.some(x=>!x||!isId(x.id)||typeof x.label!=="string"||!x.details||typeof x.details!=="object"||Array.isArray(x.details)))throw Error("No se pudo consultar la configuración.");
  return {items:data,nextCursor:data.length===limit?data.at(-1).id:null};
 },
 async save(kind,fields,requestId){
  if(!["location","category","default_categories","grant","reorder"].includes(kind)||!isId(requestId)||!fields||typeof fields!=="object"||Array.isArray(fields))throw Error("Solicitud inválida.");
  const {data,error}=await rpc("inventory_setup",{p_org:organizationId,p_request:requestId,p_scope:scope,p_kind:kind,p_fields:fields});
  if(error){return {ok:false,message:error.code==="42501"?"No tienes autorización para configurar este módulo.":error.code==="23514"?"Revisa las reglas de configuración.":"No se pudo confirmar el cambio. Reintenta con la misma solicitud."};}
  if(data?.ok!==true||!isId(data.event_id))return {ok:false,message:"El servidor no confirmó el cambio."};
  return {ok:true,id:data.event_id,insertedCategories:Number.isInteger(data.inserted_categories)?data.inserted_categories:null};
 }
 };
}
export {createInventorySetupTransport};
