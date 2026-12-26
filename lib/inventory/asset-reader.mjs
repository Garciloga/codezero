// Authenticated read adapter; server owns the permissions.
function createAssetReader(rpc,organizationId){
 const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(typeof rpc!=="function"||!isId(organizationId))throw Error("Invalid inventory reader");
 async function read(mode,{asset=null,employee=null,after=null,limit=50}={}){
  if(!["mine","detail","offboarding"].includes(mode)||!Number.isInteger(limit)||limit<1||limit>100||(after!==null&&!isId(after))||(mode==="detail"&&!isId(asset))||(mode==="offboarding"&&!isId(employee)))throw Error("Invalid inventory read");
  const {data,error}=await rpc("inventory_asset_read",{p_org:organizationId,p_mode:mode,p_asset:asset,p_employee:employee,p_after:after,p_limit:limit});
  if(error)throw Error("No se pudo consultar el inventario.");
  const isItem=r=>r&&isId(r.id)&&typeof r.tag==="string"&&typeof r.name==="string"&&["stored","assigned","loaned","retired"].includes(r.status)&&["new","good","fair","damaged","lost","maintenance"].includes(r.condition);
  if(mode==="detail"){if(!isItem(data)||data.id!==asset||!Array.isArray(data.accessories)||!Array.isArray(data.history))throw Error("Invalid asset response");return data;}
  if(!Array.isArray(data)||data.length>limit||data.some(r=>!isItem(r)))throw Error("Invalid asset list");
  if(mode==="mine"&&data.some(r=>!["assigned","loaned"].includes(r.status)||"cost" in r||"custodian_id" in r||!Array.isArray(r.accessories)))throw Error("Invalid private asset list");
  if(mode==="offboarding"&&data.some(r=>!["return_required","already_stored","verify_retired_link","verify_other_custodian"].includes(r.return_status)))throw Error("Invalid checklist");
  return {items:data,nextCursor:data.length===limit?data[data.length-1].id:null};
 }
 return {mine:(options)=>read("mine",options),detail:asset=>read("detail",{asset}),offboarding:(employee,options={})=>read("offboarding",{...options,employee})};
}
export {createAssetReader};
