// Deterministic read-only presentation model. No generated predictions or automatic actions.
// Paginated alerts (round 2, block 3 G4): `inventory_insights` still returns the
// first 200 alerts; `inventory_insights_alerts_page` serves the rest, one cursor
// page at a time. The pager below appends pages to the model built by
// summarizeInventoryInsights without ever re-presenting a partial total as global.
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function validateAlert(a,scope,strictIds=false){
 const known=["out_of_stock","low_stock","excess_stock","expired_lot","expiring_lot","overdue_loan","maintenance_due","supplier_order_overdue"];
 if(!a||!known.includes(a.kind)||!Number.isInteger(a.priority)||a.priority<1||a.priority>4||typeof a.entity_id!=="string"||typeof a.name!=="string"||!a.facts||typeof a.facts!=="object"||Array.isArray(a.facts))throw Error("Invalid inventory alert");
 if(strictIds&&!isId(a.entity_id))throw Error("Invalid inventory alert");
 if(a.facts.product_id!==undefined&&a.facts.product_id!==null&&!isId(a.facts.product_id))throw Error("Invalid inventory alert");
 if(scope==="operations"&&["overdue_loan","maintenance_due"].includes(a.kind))throw Error("Invalid asset alert scope");
 return a;
}
function summarizeInventoryInsights(data,scope,locationId){
 if(!data||data.read_only!==true||data.scope!==scope||data.location_id!==locationId||!Array.isArray(data.alerts)||!Array.isArray(data.transfer_candidates)||!Array.isArray(data.activity_30d)||!Number.isSafeInteger(data.alert_count)||data.alert_count<data.alerts.length||data.alerts.length>200)throw Error("Invalid inventory insights");
 const alerts=data.alerts.map(a=>validateAlert(a,scope));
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
// Server order for alerts: (priority, kind, entity_id, facts.product_id nulls last).
function alertProductId(a){const v=a.facts?.product_id;return v===undefined||v===null?null:v}
function compareAlerts(a,b){
 if(a.priority!==b.priority)return a.priority-b.priority;
 if(a.kind!==b.kind)return a.kind<b.kind?-1:1;
 if(a.entity_id!==b.entity_id)return a.entity_id<b.entity_id?-1:1;
 const pa=alertProductId(a),pb=alertProductId(b);
 if(pa===pb)return 0;if(pa===null)return 1;if(pb===null)return -1;return pa<pb?-1:1;
}
function alertKey(a){return a.priority+"|"+a.kind+"|"+a.entity_id+"|"+(alertProductId(a)??"")}
/** Strict page parser for `inventory_insights_alerts_page`. `after`/`afterProduct`
 * describe the cursor the page was requested with (null for the first page). */
function parseAlertsPage(data,scope,locationId,after=null,afterProduct=null,limit=50){
 if(!data||typeof data!=="object"||Array.isArray(data)||data.read_only!==true||data.scope!==scope||data.location_id!==locationId
  ||!Number.isSafeInteger(data.total)||data.total<0||data.alert_count!==data.total||!Array.isArray(data.alerts)
  ||data.alerts.length>limit||data.alerts.length>data.total||typeof data.has_more!=="boolean"
  ||(data.next_cursor!==null&&!isId(data.next_cursor))
  ||(data.next_cursor_product!==undefined&&data.next_cursor_product!==null&&!isId(data.next_cursor_product))
  ||data.has_more!==(data.next_cursor!==null)
  ||(!data.has_more&&data.next_cursor_product!=null)
  ||typeof data.as_of!=="string"||!Number.isFinite(Date.parse(data.as_of))
  ||typeof data.local_date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(data.local_date))throw Error("Invalid inventory alerts page");
 if((after===null&&afterProduct!==null)||(after!==null&&!isId(after))||(afterProduct!==null&&!isId(afterProduct)))throw Error("Invalid inventory alerts cursor");
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error("Invalid inventory alerts page");
 const alerts=data.alerts.map(a=>validateAlert(a,scope,true));
 for(let i=1;i<alerts.length;i++)if(compareAlerts(alerts[i-1],alerts[i])>=0)throw Error("Invalid inventory alerts page");
 return {asOf:data.as_of,localDate:data.local_date,alertCount:data.total,alerts,total:data.total,nextCursor:data.next_cursor,nextCursorProduct:data.next_cursor_product??null,hasMore:data.has_more};
}
/** Cursor of the last alert of a model built by summarizeInventoryInsights (or a
 * previous appendAlerts). Null when there is nothing more to load. */
function alertsPageCursor(model){
 if(!model||!Array.isArray(model.alerts)||!model.hasMoreAlerts||!model.alerts.length)return null;
 const last=model.alerts[model.alerts.length-1];
 if(!isId(last.entity_id))throw Error("Invalid inventory alert");
 return {after:last.entity_id,afterProduct:alertProductId(last)};
}
/** Appends a validated alerts page to a model. Throws (stale) when the server
 * total changed between the first read and this page, so a partial total is
 * never presented as the current total. */
function appendAlerts(model,pageData,scope,locationId,after=null,afterProduct=null,limit=50){
 if(!model||!Array.isArray(model.alerts)||!Number.isSafeInteger(model.alertCount))throw Error("Invalid inventory insights");
 const page=parseAlertsPage(pageData,scope,locationId,after,afterProduct,limit);
 if(page.total!==model.alertCount)throw Error("Las alertas cambiaron; vuelve a cargar.");
 if(after!==null){
  const last=model.alerts[model.alerts.length-1];
  if(!last||last.entity_id!==after||alertProductId(last)!==afterProduct)throw Error("La página no continúa las alertas cargadas.");
 }
 const seen=new Set(model.alerts.map(alertKey));
 for(const a of page.alerts){if(seen.has(alertKey(a)))throw Error("Invalid inventory alerts page");seen.add(alertKey(a))}
 const alerts=[...model.alerts,...page.alerts];
 return {...model,alerts,visibleAlerts:alerts.length,hasMoreAlerts:page.hasMore,criticalVisible:alerts.filter(a=>a.priority===1).length};
}
/** Pager over `inventory_insights_alerts_page`. The first 200 alerts come from
 * `inventory_insights` (workspace load); loadMore appends 50 at a time. */
function createAlertsPager(rpc,org,locationId,scope,expiryDays){
 if(typeof rpc!=="function"||!isId(org)||!isId(locationId)||!["assets","operations"].includes(scope)||!Number.isInteger(expiryDays)||expiryDays<1||expiryDays>90)throw Error("Configuración inválida.");
 return {
  async loadMore(model,limit=50){
   if(!model||!model.hasMoreAlerts)return model;
   if(!Number.isInteger(limit)||limit<1||limit>100)throw Error("Límite de página inválido.");
   const cursor=alertsPageCursor(model);
   if(!cursor)throw Error("No hay más alertas que cargar.");
   const {data,error}=await rpc("inventory_insights_alerts_page",{p_org:org,p_location:locationId,p_scope:scope,p_expiry_days:expiryDays,p_after:cursor.after,p_after_product:cursor.afterProduct,p_limit:limit});
   if(error)throw Error(error.code==="42501"?"No tienes permiso para consultar las alertas.":"No se pudieron cargar más alertas.");
   return appendAlerts(model,data,scope,locationId,cursor.after,cursor.afterProduct,limit);
  }
 };
}
export {summarizeInventoryInsights,parseAlertsPage,appendAlerts,alertsPageCursor,createAlertsPager,compareAlerts};
