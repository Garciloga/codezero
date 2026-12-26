// Employee equipment: incident reports (own custody only) and onboarding/offboarding checklists.
// Checklists inform; they never block employment actions or trigger payroll deductions.
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const INCIDENT_KINDS=["damage","loss","malfunction","other"];
const ERR={"42501":"Solo puedes reportar equipos que tienes asignados.","22023":"Revisa el tipo y la descripción.","23514":"La incidencia ya fue atendida."};
async function reportIncident(rpc,org,{asset_id,kind,description},requestId){
 const text=typeof description==="string"?description.trim():"";
 if(!isId(org)||!isId(asset_id)||!isId(requestId))return {ok:false,message:"Solicitud inválida."};
 if(!INCIDENT_KINDS.includes(kind))return {ok:false,message:"Selecciona el tipo de incidencia."};
 if(!text||text.length>1000)return {ok:false,message:"Describe lo ocurrido (máximo 1000 caracteres)."};
 const {data,error}=await rpc("inventory_incident_report",{p_org:org,p_request:requestId,p_fields:{asset_id,kind,description:text}});
 if(error)return {ok:false,message:ERR[error.code]??"No se pudo registrar la incidencia. Reintenta sin cambiar los datos."};
 if(data?.ok!==true||!isId(data.event_id))return {ok:false,message:"El servidor no confirmó la incidencia."};
 return {ok:true};
}
function parseDossier(d){
 if(!d||!Array.isArray(d.assets)||!Array.isArray(d.documents)||!Array.isArray(d.incidents))throw Error("Expediente inválido.");
 if(d.assets.some(a=>!a||!isId(a.id)||typeof a.tag!=="string"||"cost" in a))throw Error("Expediente inválido.");
 return d;
}
/** mode: onboarding (delivery) or offboarding (return). Items are informative tasks with a status. */
function buildChecklist(mode,dossier){
 const d=parseDossier(dossier),items=[];
 const signed=(assetId,kinds)=>d.documents.some(x=>x.asset_id===assetId&&kinds.includes(x.kind)&&x.signature_status==="COMPLETED");
 const pending=(assetId,kinds)=>d.documents.some(x=>x.asset_id===assetId&&kinds.includes(x.kind)&&x.signature_status==="PENDING");
 const roots=d.assets.filter(a=>!a.parent_id||!d.assets.some(p=>p.id===a.parent_id));
 const kids=id=>d.assets.filter(a=>a.parent_id===id);
 if(mode==="onboarding"){
  if(!d.assets.length)items.push({key:"none",label:"Sin equipo asignado todavía",detail:"Asigna el equipo desde Inventory 360° › Activos › Gestionar custodia.",status:"pending"});
  for(const a of roots){
   items.push({key:"deliver:"+a.id,label:`Entregar ${a.name} (${a.tag})`,detail:a.serial?`Serie ${a.serial}`:"Sin serie registrada",status:"done"});
   for(const k of kids(a.id))items.push({key:"acc:"+k.id,label:`Accesorio: ${k.name} (${k.tag})`,detail:k.serial?`Serie ${k.serial}`:"Sin serie registrada",status:"done"});
   items.push({key:"sign:"+a.id,label:`Responsiva firmada de ${a.tag}`,detail:signed(a.id,["delivery","loan"])?"Firmada por la persona":pending(a.id,["delivery","loan"])?"Pendiente de firma":"Genera la responsiva desde la ficha del activo",status:signed(a.id,["delivery","loan"])?"done":"pending"});
  }
 }else{
  for(const a of d.assets)items.push({key:"return:"+a.id,label:`${a.parent_id?"Accesorio":"Devolver"}: ${a.name} (${a.tag})`,detail:(a.serial?`Serie ${a.serial} · `:"")+(a.status==="loaned"?"Préstamo":"Asignado")+" · verificar físicamente al recibir",status:"pending"});
  if(!d.assets.length)items.push({key:"returned",label:"Sin equipo pendiente de devolución",detail:"La persona no tiene activos bajo su custodia.",status:"done"});
  const returnedDocs=d.documents.filter(x=>x.kind==="return");
  for(const r of returnedDocs)items.push({key:"ack:"+r.asset_id+r.created_at,label:`Acuse de devolución de ${r.asset_tag}`,detail:r.signature_status==="COMPLETED"?"Acuse registrado":r.signature_status==="PENDING"?"Pendiente de acuse":"Solicitud cancelada",status:r.signature_status==="COMPLETED"?"done":"pending"});
 }
 for(const i of d.incidents)items.push({key:"inc:"+i.id,label:`Incidencia abierta en ${i.asset_tag}`,detail:String(i.description??"").slice(0,200),status:"attention"});
 const open=items.filter(i=>i.status!=="done").length;
 return {items,open,note:"Este checklist informa; no bloquea la salida ni genera descuentos de nómina."};
}
export {INCIDENT_KINDS,reportIncident,parseDossier,buildChecklist};
