// Settings client: current grants review, location edits, alert parameters and audit trail. Server authorizes everything.
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const ERR={"42501":"Solo la administración con licencia del módulo puede cambiar los ajustes.","23514":"El cambio no cumple las reglas: revisa que el suplente sea distinto del responsable o que la ubicación no tenga existencias, equipos, sububicaciones ni transferencias abiertas.","22023":"Datos inválidos o en conflicto con un envío anterior."};
function buildParameters(input){
 const out={};for(const [k,max] of [["expiry_alert_days",90],["warranty_alert_days",180],["maintenance_lead_days",90]]){
  const v=input[k];if(v===undefined||v==="")continue;if(!/^\d+$/.test(String(v)))throw Error("Usa números enteros.");const n=Number(v);
  if(n>max||(k!=="maintenance_lead_days"&&n<1))throw Error(`Valor fuera de rango (${k==="maintenance_lead_days"?0:1}–${max}).`);out[k]=n}
 if(!Object.keys(out).length)throw Error("Escribe al menos un valor.");return out;
}
function buildLocationEdit(input){
 if(!isId(input.location_id))throw Error("Selecciona la ubicación.");
 const out={location_id:input.location_id};
 if(typeof input.name==="string"){const t=input.name.trim();if(!t||t.length>160)throw Error("Nombre inválido.");out.name=t}
 for(const k of ["responsible_user_id","deputy_user_id"])if(k in input){if(input[k]&&!isId(input[k]))throw Error("Persona inválida.");out[k]=input[k]||""}
 if(out.responsible_user_id&&out.responsible_user_id===out.deputy_user_id)throw Error("El suplente debe ser distinto del responsable.");
 if("contact_email" in input){const e=String(input.contact_email??"").trim();if(e&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))throw Error("Correo inválido.");out.contact_email=e}
 if("contact_phone" in input){const p=String(input.contact_phone??"").trim();if(p.length>40)throw Error("Teléfono inválido.");out.contact_phone=p}
 if(typeof input.active==="boolean")out.active=input.active;
 return out;
}
const ENTITY={grant:"Permiso",location:"Ubicación",reorder:"Política de reposición",parameters:"Parámetros"};
const OPERATION={insert:"Alta",update:"Cambio",delete:"Eliminación"};
/** Field-level diff for the audit trail; ignores technical keys. */
function auditChanges(before,after){
 const skip=new Set(["organization_id","id","updated_at","scope","location_id","user_id","product_id"]);
 const keys=[...new Set([...Object.keys(before??{}),...Object.keys(after??{})])].filter(k=>!skip.has(k));
 return keys.filter(k=>JSON.stringify(before?.[k]??null)!==JSON.stringify(after?.[k]??null)).map(k=>({field:k,before:before?.[k]??null,after:after?.[k]??null}));
}
function createSettings(rpc,org,scope){
 if(typeof rpc!=="function"||!isId(org)||!["assets","operations"].includes(scope))throw Error("Configuración inválida.");
 const read=async(kind,location=null)=>{const {data,error}=await rpc("inventory_settings_read",{p_org:org,p_scope:scope,p_kind:kind,p_location:location});if(error)throw Error(ERR[error.code]??"No se pudo consultar la configuración.");return data};
 async function readAudit(after=null){
  if(after!==null&&!isId(after))throw Error("Consulta inválida.");
  const {data,error}=await rpc("inventory_settings_audit_page",{p_org:org,p_scope:scope,p_after:after,p_limit:50});
  if(error)throw Error(ERR[error.code]??"No se pudo consultar el historial de cambios.");
  if(!Array.isArray(data?.items)||data.items.length>50||data.items.some(row=>!row||!isId(row.id))
   ||(data.next_cursor!==null&&(!isId(data.next_cursor)||data.items.at(-1)?.id!==data.next_cursor)))throw Error("Respuesta inválida.");
  return {items:data.items,nextCursor:data.next_cursor};
 }
 return {read,readAudit,async update(kind,fields,requestId){if(!isId(requestId))return {ok:false,message:"Solicitud inválida."};const {data,error}=await rpc("inventory_settings_update",{p_org:org,p_request:requestId,p_scope:scope,p_kind:kind,p_fields:fields});if(error)return {ok:false,message:ERR[error.code]??"No se pudo confirmar el cambio."};if(data?.ok!==true)return {ok:false,message:"El servidor no confirmó el cambio."};return {ok:true}}};
}
export {buildParameters,buildLocationEdit,auditChanges,createSettings,ENTITY,OPERATION};
