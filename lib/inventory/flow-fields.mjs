function buildFlowCommand(mode,context,raw){
 const id=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const requireId=v=>{if(!id(v))throw Error("Selecciona un registro válido.");return v};
 const quantity=(scale,zero=false)=>{if(!Number.isInteger(scale)||scale<0||scale>6||typeof raw.quantity!=="string"||!/^\d+(?:\.\d+)?$/.test(raw.quantity))throw Error("Cantidad inválida.");const [a,b=""]=raw.quantity.split(".");if(b.length>scale)throw Error("Demasiados decimales.");const n=Number(a+b.padEnd(scale,"0"));if(!Number.isSafeInteger(n)||n<(zero?0:1))throw Error("Cantidad inválida.");return n};
 const reason=()=>{const s=typeof raw.reason==="string"?raw.reason.trim():"";if(!s||s.length>500)throw Error("Indica un motivo.");return s};
 if(!context||!raw)throw Error("Operación inválida.");
 const loc=requireId(context.locationId);
 if(mode==="dispatch"||mode==="count_open"){
  if(!context.canOperate||!context.product)throw Error("Selecciona un producto autorizado.");
  const fields={product_id:requireId(context.product.id),location_id:loc,reason:reason()};
  if(context.product.tracks_lots)fields.lot_id=requireId(raw.lot);
  if(mode==="dispatch"){
   const dest=requireId(raw.destination);if(dest===loc||!context.destinationIds.includes(dest))throw Error("Selecciona otro almacén autorizado.");
   fields.destination_id=dest;fields.quantity=quantity(context.product.unit_scale);
  }
  return {kind:mode,fields};
 }
 const row=context.row;
 if(!row)throw Error("Selecciona un movimiento.");
 if(mode==="transfer_receive"){
  if(row.can_receive!==true||!["in_transit","partial"].includes(row.status))throw Error("Recepción no autorizada.");
  const q=quantity(row.unit_scale);if(!Number.isSafeInteger(row.remaining)||q>row.remaining)throw Error("La cantidad supera lo pendiente.");
  return {kind:mode,fields:{transfer_id:requireId(row.id),quantity:q,reason:reason()}};
 }
 if(mode==="count_submit"){
  if(row.status!=="open"||row.can_submit!==true)throw Error("Conteo no autorizado.");
  return {kind:mode,fields:{session_id:requireId(row.id),quantity:quantity(row.unit_scale,true)}};
 }
 if(mode==="count_approve"){
  if(row.status!=="submitted"||row.can_approve!==true||raw.confirm!=="true")throw Error("Confirma la conciliación autorizada.");
  return {kind:mode,fields:{session_id:requireId(row.id)}};
 }
 if(mode==="count_cancel"){
  if(row.can_submit!==true||row.status!=="open"||raw.confirm!=="true")throw Error("Confirma la cancelación.");
  return {kind:mode,fields:{session_id:requireId(row.id)}};
 }
 throw Error("Operación inválida.");
}
export {buildFlowCommand};
