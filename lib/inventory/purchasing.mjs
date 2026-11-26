// Multi-line purchase orders over authenticated RPCs. No external purchases or payments are ever sent.
import {toBaseUnits} from "./lots.mjs";
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function moneyToMinor(text){
 const v=typeof text==="string"?text.trim().replace(",","."):"";
 if(!v)return null;
 const m=/^(\d+)(?:\.(\d{1,2}))?$/.exec(v);if(!m)throw Error("Costo inválido: usa hasta 2 decimales.");
 const n=Number(m[1]+(m[2]??"").padEnd(2,"0"));if(!Number.isSafeInteger(n))throw Error("Costo demasiado grande.");return n;
}
function buildOrder({supplier_id,location_id,currency,expected_on,lines},products){
 if(!isId(supplier_id))throw Error("Selecciona el proveedor.");
 if(!isId(location_id))throw Error("Ubicación inválida.");
 if(!/^[A-Z]{3}$/.test(currency??""))throw Error("Selecciona la moneda.");
 if(expected_on&&!/^\d{4}-\d{2}-\d{2}$/.test(expected_on))throw Error("Fecha de entrega inválida.");
 if(!Array.isArray(lines)||lines.length<1)throw Error("Agrega al menos un producto.");
 if(lines.length>50)throw Error("Máximo 50 partidas por orden.");
 const seen=new Set();
 const out=lines.map((l,i)=>{
  const p=products.find(x=>x.value===l.product_id);
  if(!p)throw Error(`Partida ${i+1}: selecciona un producto.`);
  if(seen.has(p.value))throw Error(`Partida ${i+1}: el producto ya está en la orden.`);seen.add(p.value);
  let quantity;try{quantity=toBaseUnits(l.quantity??"",p.unitScale)}catch(e){throw Error(`Partida ${i+1}: ${e.message}`)}
  let cost;try{cost=moneyToMinor(l.unit_cost??"")}catch(e){throw Error(`Partida ${i+1}: ${e.message}`)}
  return cost===null?{product_id:p.value,quantity}:{product_id:p.value,quantity,unit_cost_minor:cost};
 });
 return {supplier_id,location_id,currency,...(expected_on?{expected_on}:{}),lines:out};
}
/** Rounds a desired quantity up to supplier minimum and pack size (integers in base units). */
function roundToTerms(qty,terms){
 if(!Number.isSafeInteger(qty)||qty<1)return qty;
 if(!terms)return qty;
 const pack=Math.max(1,terms.pack_units|0),min=Math.max(0,terms.minimum_units|0);
 const target=Math.max(qty,min);return Math.ceil(target/pack)*pack;
}
const ERR={"42501":"No tienes permiso para esta operación de compras. La aprobación debe hacerla otra persona con permiso de aprobación y acceso a costos.","23514":"La orden no permite este cambio en su etapa actual o no cumple las condiciones del proveedor (mínimo y empaque).","22023":"Datos inválidos o en conflicto con un envío anterior.","23505":"Registro duplicado."};
function mapError(error){return ERR[error?.code]??"No se pudo confirmar la operación. Reintenta sin cambiar los datos."}
function validateReceipt(r){
 if(!r||!isId(r.id)||!isId(r.line_id)||!Number.isSafeInteger(r.quantity)||r.quantity<1
  ||(r.lot_id!==null&&!isId(r.lot_id))||typeof r.delivery_reference!=="string"
  ||typeof r.received_at!=="string"||!Number.isFinite(Date.parse(r.received_at))
  ||typeof r.received_by!=="string")throw Error("Recepción inválida.");
 return r;
}
/** Server order for receipts: (received_at desc, id desc). */
function compareReceipts(a,b){
 if(a.received_at!==b.received_at)return a.received_at<b.received_at?1:-1;
 return a.id<b.id?1:-1;
}
function parseOrder(d){
 if(!d||!isId(d.id)||typeof d.status!=="string"||!Array.isArray(d.lines)||!Array.isArray(d.receipts)||d.lines.some(l=>!l||!isId(l.id)||!Number.isSafeInteger(l.ordered)||!Number.isSafeInteger(l.received)||l.received>l.ordered))throw Error("Orden inválida.");
 d.receipts.forEach(validateReceipt);
 // New shape (round 2, block 3 G4): the reader caps `receipts` at the first 50
 // and reports the total + the cursor of the last shown receipt. The old shape
 // (no receipt_total) is still accepted for rollback compatibility.
 if(d.receipt_total!==undefined||d.receipts_next_cursor!==undefined){
  if(!Number.isSafeInteger(d.receipt_total)||d.receipt_total<0||d.receipt_total<d.receipts.length
   ||d.receipts.length>50||(d.receipts_next_cursor!==null&&!isId(d.receipts_next_cursor))
   ||(d.receipt_total>d.receipts.length)!==(d.receipts_next_cursor!==null)
   ||(d.receipt_total>d.receipts.length&&d.receipts_next_cursor!==d.receipts[d.receipts.length-1]?.id))throw Error("Orden inválida.");
 }
 return d;
}
/** Strict page parser for `inventory_purchase_receipts_page` (round 2, block 3 G4). */
function parseReceiptsPage(data,limit=50){
 if(!data||typeof data!=="object"||Array.isArray(data)||!Array.isArray(data.items)
  ||!Number.isSafeInteger(data.total)||data.total<0||data.items.length>limit||data.items.length>data.total
  ||(data.next_cursor!==null&&!isId(data.next_cursor)))throw Error("Historial de recepciones inválido.");
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error("Historial de recepciones inválido.");
 const items=data.items.map(validateReceipt);
 for(let i=1;i<items.length;i++)if(compareReceipts(items[i-1],items[i])>=0)throw Error("Historial de recepciones inválido.");
 return {items,total:data.total,nextCursor:data.next_cursor};
}
function createPurchasing(rpc,org){
 if(typeof rpc!=="function"||!isId(org))throw Error("Configuración inválida.");
 const call=async(name,args)=>{const {data,error}=await rpc(name,{p_org:org,...args});if(error)return {ok:false,message:mapError(error)};if(data?.ok!==true)return {ok:false,message:"El servidor no confirmó la operación."};return {ok:true,data}};
 return {
  create:(fields,requestId)=>isId(requestId)?call("inventory_purchase_create",{p_request:requestId,p_fields:fields}).then(r=>r.ok?(isId(r.data.order_id)?{ok:true,orderId:r.data.order_id}:{ok:false,message:"El servidor no confirmó la orden."}):r):Promise.resolve({ok:false,message:"Solicitud inválida."}),
  setLine:(fields,requestId)=>isId(requestId)?call("inventory_purchase_line_set",{p_request:requestId,p_fields:fields}):Promise.resolve({ok:false,message:"Solicitud inválida."}),
  stage:(kind,fields,requestId)=>["purchase_submit","purchase_approve","purchase_cancel","purchase_receive"].includes(kind)&&isId(requestId)?call("inventory_submit",{p_request:requestId,p_kind:kind,p_fields:fields}):Promise.resolve({ok:false,message:"Solicitud inválida."}),
  setTerms:(fields,requestId)=>isId(requestId)?call("inventory_supplier_terms_set",{p_request:requestId,p_fields:fields}):Promise.resolve({ok:false,message:"Solicitud inválida."}),
  async read(order){if(!isId(order))throw Error("Orden inválida.");const {data,error}=await rpc("inventory_purchase_read",{p_org:org,p_order:order});if(error)throw Error(error.code==="42501"?"No tienes acceso a esta orden.":"No se pudo consultar la orden.");return parseOrder(data)},
  /** One receipts page from `inventory_purchase_receipts_page`. `after` is the
   * receipt id of the last receipt of the previous page (null for the first). */
  async readReceipts(order,after=null,limit=50){
   if(!isId(order)||(after!==null&&!isId(after))||!Number.isInteger(limit)||limit<1||limit>100)throw Error("Historial de recepciones inválido.");
   const {data,error}=await rpc("inventory_purchase_receipts_page",{p_org:org,p_order:order,p_after:after,p_limit:limit});
   if(error)throw Error(error.code==="42501"?"No tienes acceso a esta orden.":"No se pudo consultar el historial de recepciones.");
   return parseReceiptsPage(data,limit);
  }
 };
}
export {moneyToMinor,buildOrder,roundToTerms,parseOrder,parseReceiptsPage,createPurchasing};
