// Client-side input normalization only; server enforces authorization and invariants.
function setupFields(kind,raw){
 const id=(v)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const uid=(key,required=true)=>{const v=raw[key];if((v==null||v==="")&&!required)return null;if(!id(v))throw Error("Selecciona "+key);return v;};
 const txt=(key,max,required=true)=>{const v=raw[key];if(v==null||v===""){if(!required)return null;throw Error("Completa "+key)}if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw Error("Revisa "+key);return v.trim()};
 const num=(key)=>{const v=raw[key];if(typeof v!=="string"||!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))throw Error("Cantidad inválida: "+key);return Number(v)};
 const flag=(key)=>{if(!["true","false"].includes(raw[key]))throw Error("Selecciona todos los permisos");return raw[key]==="true"};
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Formulario inválido");
 switch(kind){
 case "default_categories":return {};
 case "category":return {name:txt("name",120)};
 case "location":{
 const type=raw.kind;if(!["warehouse","office","store_floor","zone","shelf"].includes(type))throw Error("Selecciona el tipo de ubicación");
 const parent=uid("parent_id",["zone","shelf"].includes(type));
 if(parent&&!["zone","shelf"].includes(type))throw Error("La ubicación principal no debe tener padre");
 const email=txt("contact_email",254,false);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Correo inválido");
 return {branch_id:uid("branch_id"),parent_id:parent,code:txt("code",60).toUpperCase(),name:txt("name",160),kind:type,responsible_user_id:uid("responsible_user_id",false),deputy_user_id:uid("deputy_user_id",false),contact_email:email,contact_phone:txt("contact_phone",40,false)};
 }
 case "grant":{
 const can_view=flag("can_view"),can_operate=flag("can_operate"),can_approve=flag("can_approve"),can_view_cost=flag("can_view_cost");
 if(!can_view&&(can_operate||can_approve||can_view_cost))throw Error("Activa consulta antes de otorgar otros permisos");
 return {location_id:uid("location_id"),user_id:uid("user_id"),can_view,can_operate,can_approve,can_view_cost};
 }
 case "reorder":{
 const minimum_units=num("minimum_units"),target_units=num("target_units"),safety_units=num("safety_units"),lead_days=num("lead_days");
 if(target_units<minimum_units||safety_units>target_units||lead_days>3650)throw Error("Revisa mínimos, objetivo, seguridad y plazo");
 return {location_id:uid("location_id"),product_id:uid("product_id"),minimum_units,target_units,safety_units,lead_days};
 }
 default:throw Error("Configuración no disponible");
 }
}
export {setupFields};
