// Lot reads, lot registration and exact decimal-unit conversion. The server revalidates everything.
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const OUTGOING=new Set(["sale","consume","waste","supplier_return"]);
/** "1.25" with scale 3 -> 1250 base units. Exact string arithmetic; never floats. */
function toBaseUnits(text,scale){
 if(!Number.isInteger(scale)||scale<0||scale>6)throw Error("Unidad inválida.");
 const v=typeof text==="string"?text.trim().replace(",","."):"";
 const m=/^(\d+)(?:\.(\d+))?$/.exec(v);
 if(!m)throw Error("Cantidad inválida.");
 const frac=m[2]??"";
 if(frac.length>scale)throw Error(scale===0?"Esta unidad no admite decimales.":"Máximo "+scale+" decimales para esta unidad.");
 const digits=(m[1]+frac.padEnd(scale,"0")).replace(/^0+(?=\d)/,"");
 const n=Number(digits);
 if(!Number.isSafeInteger(n))throw Error("Cantidad demasiado grande.");
 if(n<1)throw Error("La cantidad debe ser mayor que cero.");
 return n;
}
function fromBaseUnits(n,scale){
 if(!Number.isSafeInteger(n)||n<0||!Number.isInteger(scale)||scale<0||scale>6)return "—";
 if(scale===0)return String(n);
 const s=String(n).padStart(scale+1,"0");
 const frac=s.slice(-scale).replace(/0+$/,"");
 return s.slice(0,-scale)+(frac?"."+frac:"");
}
function parseLots(data){
 if(!Array.isArray(data)||data.length>100)throw Error("Respuesta de lotes inválida.");
 const seen=new Set();
 return data.map(l=>{
  if(!l||!isId(l.id)||seen.has(l.id)||typeof l.lot_code!=="string"||(l.expires_on!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(l.expires_on))||typeof l.expired!=="boolean"||![l.physical,l.reserved,l.available].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error("Lote inválido.");
  seen.add(l.id);return {id:l.id,lot_code:l.lot_code,expires_on:l.expires_on,expired:l.expired,physical:l.physical,reserved:l.reserved,available:l.available};
 });
}
/** FEFO suggestion. Input lots arrive FEFO-ordered from the server; expired lots are only eligible for waste. */
function suggestLot(lots,movement){
 if(!OUTGOING.has(movement))return null;
 return lots.find(l=>l.available>0&&(movement==="waste"||!l.expired))?.id??null;
}
function lotProblem(lot,movement,qty){
 if(!lot)return null;
 if(lot.expired&&(movement==="sale"||movement==="consume"))return "Lote caducado: no se permite venta ni consumo.";
 if(OUTGOING.has(movement)&&Number.isSafeInteger(qty)&&qty>lot.available)return "La cantidad supera lo disponible en el lote.";
 return null;
}
function createLotClient(rpc,org){
 if(typeof rpc!=="function"||!isId(org))throw Error("Configuración inválida.");
 return {
  async read(location,scope,product,search=""){
   if(!isId(location)||!isId(product)||!["assets","operations"].includes(scope))throw Error("Consulta de lotes inválida.");
   const term=search.trim();
   if(term.length>100)throw Error("El código de lote es demasiado largo.");
   const {data,error}=await rpc(term?"inventory_lot_search":"inventory_lot_read",{
    p_org:org,p_location:location,p_scope:scope,p_product:product,p_limit:100,...(term?{p_search:term}:{})
   });
   if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar lotes.":"No se pudieron consultar los lotes.");
   return parseLots(data);
  },
  async create(location,{product_id,lot_code,expires_on},requestId){
   const code=typeof lot_code==="string"?lot_code.trim():"";
   if(!isId(location)||!isId(product_id)||!isId(requestId))return {ok:false,message:"Solicitud inválida."};
   if(!code||code.length>100)return {ok:false,message:"Escribe el código del lote (máximo 100 caracteres)."};
   if(expires_on&&!/^\d{4}-\d{2}-\d{2}$/.test(expires_on))return {ok:false,message:"Fecha de caducidad inválida."};
   const fields={product_id,lot_code:code,...(expires_on?{expires_on}:{})};
   const {data,error}=await rpc("inventory_lot_create",{p_org:org,p_request:requestId,p_location:location,p_fields:fields});
   if(error){const m={"42501":"No tienes permiso para registrar lotes de este producto.","23505":"Ya existe un lote con ese código para este producto.","22023":"Datos del lote inválidos."};return {ok:false,message:m[error.code]??"No se pudo confirmar el lote. Reintenta sin cambiar los datos."};}
   if(data?.ok!==true||!isId(data.lot_id))return {ok:false,message:"El servidor no confirmó el lote."};
   return {ok:true,lotId:data.lot_id};
  }
 };
}
export {toBaseUnits,fromBaseUnits,parseLots,suggestLot,lotProblem,createLotClient};
