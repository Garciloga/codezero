// Registro y consulta de operaciones fallidas de Inventory 360° (Frente 8,
// Bloque 3, ronda 2). Complementa —no sustituye— el reintento idempotente con
// request_id (inventory_command_receipts + advisory lock): cuando un comando
// falla, el cliente (o la ruta de servidor que lo invocó) registra el fallo
// aquí con el mismo request_id para poder verlo, reintentarlo y resolverlo.
// El payload nunca se guarda: el servidor conserva solo su hash md5, para
// poder reconocer reintentos del mismo envío sin duplicar datos.
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const FAILURE_STATUSES=["pending","retrying","dead","resolved"];
const FAILURE_ACTIONS=["failed","retrying","resolved","dead"];
const text=(v,max,label)=>{const t=typeof v==="string"?v.trim():"";if(!t||t.length>max)throw Error(label+" (máximo "+max+" caracteres).");return t};
// El hash del payload lo calcula el servidor (md5 sobre el jsonb) para que el
// cliente no tenga que reproducir la canonicalización de Postgres.
function buildFailureEntry(input){
 if(!input||typeof input!=="object")throw Error("Fallo de operación inválido.");
 if(!isId(input.request_id))throw Error("Identificador de solicitud inválido.");
 if(typeof input.command_kind!=="string"||!input.command_kind.trim()||input.command_kind.length>80)throw Error("Tipo de comando inválido.");
 if(!input.payload||typeof input.payload!=="object"||Array.isArray(input.payload))throw Error("El payload del comando fallido debe ser un objeto.");
 if(typeof input.error_code!=="string"||!input.error_code.trim()||input.error_code.length>10)throw Error("Código de error inválido.");
 const entry={request_id:input.request_id,command_kind:input.command_kind.trim(),payload:input.payload,error_code:input.error_code.trim()};
 if(input.error_message!==undefined&&input.error_message!==null)entry.error_message=text(input.error_message,500,"Mensaje de error");
 return entry;
}
const LOG_ERRORS={"42501":"No tienes permiso para registrar este fallo.","22023":"Solicitud inválida o en conflicto con un envío anterior.","23505":"Ya existe un registro para esta solicitud."};
async function logCommandFailure(rpc,org,entry){
 if(typeof rpc!=="function"||!isId(org))return {ok:false,message:"Solicitud inválida."};
 let built;
 try{built=buildFailureEntry(entry)}catch(e){return {ok:false,message:e instanceof Error?e.message:"Datos del fallo inválidos."}}
 const {data,error}=await rpc("inventory_command_failure_log",{p_org:org,p_request:built.request_id,p_command_kind:built.command_kind,p_payload:built.payload,p_error_code:built.error_code,p_error_message:built.error_message??null});
 if(error)return {ok:false,message:LOG_ERRORS[error.code]??"No se pudo registrar el fallo. El error original sigue vigente."};
 if(data?.ok!==true||!isId(data.failure_id))return {ok:false,message:"El servidor no confirmó el registro del fallo."};
 return {ok:true,failureId:data.failure_id,attempts:typeof data.attempts==="number"?data.attempts:1,status:typeof data.status==="string"?data.status:"pending"};
}
function buildFailureResolution(input){
 if(!input||typeof input!=="object")throw Error("Resolución inválida.");
 if(!isId(input.failure_id))throw Error("Fallo inválido.");
 if(!["resolved","dead"].includes(input.status))throw Error("El estado final debe ser «resuelto» o «muerto».");
 return {failure_id:input.failure_id,status:input.status,note:text(input.note,500,"Describe cómo se resolvió o por qué se abandona")};
}
async function resolveCommandFailure(rpc,org,resolution,requestId){
 if(typeof rpc!=="function"||!isId(org)||!isId(requestId))return {ok:false,message:"Solicitud inválida."};
 let built;
 try{built=buildFailureResolution(resolution)}catch(e){return {ok:false,message:e instanceof Error?e.message:"Datos de resolución inválidos."}}
 const {data,error}=await rpc("inventory_command_failure_resolve",{p_org:org,p_request:requestId,p_failure_id:built.failure_id,p_status:built.status,p_note:built.note});
 if(error)return {ok:false,message:error.code==="42501"?"No tienes permiso para resolver este fallo. Debe hacerlo una persona con permiso de aprobación.":error.code==="23514"?"El fallo ya cambió de estado. Actualiza antes de reintentar.":"No se pudo registrar la resolución. Reintenta sin cambiar los datos."};
 if(data?.ok!==true)return {ok:false,message:"El servidor no confirmó la resolución."};
 return {ok:true};
}
async function readFailurePage(rpc,org,{status=null,locationId=null,after=null,limit=50}={}){
 if(typeof rpc!=="function"||!isId(org)||(status!==null&&!FAILURE_STATUSES.includes(status))||(locationId!==null&&!isId(locationId))||(after!==null&&!isId(after))||!Number.isInteger(limit)||limit<1||limit>50)throw Error("Consulta de operaciones fallidas inválida.");
 const {data,error}=await rpc("inventory_command_failure_page",{p_org:org,p_location:locationId,p_status:status,p_after:after,p_limit:limit});
 if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar las operaciones fallidas.":"No se pudieron cargar las operaciones fallidas.");
 if(!data||!Array.isArray(data.items)||data.items.length>limit||data.items.some(r=>!r||!isId(r.id))||(data.next_cursor!==null&&data.next_cursor!==undefined&&(!isId(data.next_cursor)||data.items.at(-1)?.id!==data.next_cursor)))throw Error("Respuesta inválida.");
 return {items:data.items,nextCursor:data.next_cursor??null};
}
// Atajo para el patrón de integración: tras un submit fallido, registra el
// fallo sin tapar el mensaje original. Nunca lanza: el registro es
// best-effort y su propio fallo no debe ocultar el error del comando.
async function recordFailedSubmit(rpc,org,{requestId,commandKind,payload,error}){
 try{
  const code=typeof error?.code==="string"?error.code:"unknown";
  return await logCommandFailure(rpc,org,{request_id:requestId,command_kind:commandKind,payload,error_code:code,error_message:typeof error?.message==="string"?error.message:null});
 }catch{return {ok:false,message:"No se pudo registrar el fallo."}}
}
export {FAILURE_STATUSES,FAILURE_ACTIONS,buildFailureEntry,logCommandFailure,buildFailureResolution,resolveCommandFailure,readFailurePage,recordFailedSubmit};
