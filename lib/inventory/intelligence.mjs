// Deterministic read-only presentation model. No generated predictions or automatic actions.
function summarizeInventoryInsights(data,scope,locationId){
 const known=["out_of_stock","low_stock","excess_stock","expired_lot","expiring_lot","overdue_loan","maintenance_due","supplier_order_overdue"];
 if(!data||data.read_only!==true||data.scope!==scope||data.location_id!==locationId||!Array.isArray(data.alerts)||!Array.isArray(data.transfer_candidates)||!Array.isArray(data.activity_30d)||!Number.isSafeInteger(data.alert_count)||data.alert_count<data.alerts.length||data.alerts.length>200)throw Error("Invalid inventory insights");
 const alerts=data.alerts.map(a=>{
  if(!known.includes(a.kind)||!Number.isInteger(a.priority)||a.priority<1||a.priority>4||typeof a.entity_id!=="string"||typeof a.name!=="string"||!a.facts||typeof a.facts!=="object"||Array.isArray(a.facts))throw Error("Invalid inventory alert");
  if(scope==="operations"&&["overdue_loan","maintenance_due"].includes(a.kind))throw Error("Invalid asset alert scope");
  return a;
 });
 const numeric=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
 const candidates=data.transfer_candidates.map(t=>{
  if(!numeric(t.quantity)||t.quantity===0||t.source_id===locationId||typeof t.source_id!=="string"||typeof t.product_id!=="string"||typeof t.source_name!=="string"||typeof t.name!=="string"||!Number.isInteger(t.unit_scale)||t.unit_scale<0||t.unit_scale>6)throw Error("Invalid transfer candidate");
  return t;
 });
 // Alternatives for a product must not be summed as a transfer plan.
 const groups=new Map();
 for(const t of candidates){if(!groups.has(t.product_id))groups.set(t.product_id,[]);groups.get(t.product_id).push(t);}
 return {scope,locationId,asOf:data.as_of,alertCount:data.alert_count,visibleAlerts:alerts.length,hasMoreAlerts:data.alert_count>alerts.length,criticalVisible:alerts.filter(a=>a.priority===1).length,alerts,transferAlternatives:[...groups.values()].map(items=>({productId:items[0].product_id,productName:items[0].name,options:items.sort((a,b)=>b.quantity-a.quantity)})),activity:data.activity_30d};
}
export {summarizeInventoryInsights};
