// REVIEW CANDIDATE ONLY — not loaded by the application. Pure JS, no Next dependencies.
function invalid(reason){throw new Error("REPLENISHMENT_"+reason)}

function isId(v){return typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)}

function isCount(v){return Number.isSafeInteger(v)&&v>=0}

function isDate(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v}

function validateContext(c){if(!c||!isId(c.organizationId)||!isId(c.locationId)||!["assets","operations"].includes(c.scope))invalid("CONTEXT");return c}

function parsePage(d,ctx,after=null,limit=100){
 validateContext(ctx);
 if(!Number.isInteger(limit)||limit<1||limit>100||(after!==null&&!isId(after)))invalid("REQUEST");
 if(!d||d.read_only!==true||d.organization_id!==ctx.organizationId||d.scope!==ctx.scope||d.location_id!==ctx.locationId||!isCount(d.product_count)||typeof d.has_more_products!=="boolean"||!Array.isArray(d.products)||d.products.length>limit||d.products.length>d.product_count||typeof d.as_of!=="string"||!Number.isFinite(Date.parse(d.as_of))||!isDate(d.local_date))invalid("PAGE");
 for(const k of ["warranties_expiring","transfers_pending","count_differences","inconsistencies"])if(!Array.isArray(d[k]))invalid("LIST");
 if(ctx.scope==="assets"?(!Number.isInteger(d.warranty_alert_days)||d.warranty_alert_days<1||d.warranty_alert_days>180):(d.warranty_alert_days!==null||d.warranties_expiring.length!==0))invalid("WARRANTY");
 let last=after;
 for(const p of d.products){
  if(!p||!isId(p.id)||(last!==null&&p.id<=last)||typeof p.name!=="string"||typeof p.sku!=="string"||typeof p.unit!=="string"||typeof p.tracks_lots!=="boolean"||!Number.isInteger(p.unit_scale)||p.unit_scale<0||p.unit_scale>6)invalid("PRODUCT");
  for(const k of ["physical","reserved","usable","demand_30","demand_90","need_units","inbound_purchase","inbound_transfer","position","safety_units","surplus_units"])if(!isCount(p[k]))invalid("QUANTITY");
  for(const k of ["history_days","minimum_units","target_units","lead_days","reorder_point"])if(p[k]!==null&&!isCount(p[k]))invalid("POLICY");
  for(const k of ["daily_demand","days_of_cover"])if(p[k]!==null&&!(typeof p[k]==="number"&&Number.isFinite(p[k])&&p[k]>=0))invalid("FORECAST");
  if(!["transfer_first","purchase","review_excess","low_rotation","no_policy","ok"].includes(p.recommendation)||!["rising","falling","stable","no_demand","short_history"].includes(p.trend)||typeof p.stockout_risk!=="boolean")invalid("SIGNAL");
  if(p.best_source!==null&&(!p.best_source||!isId(p.best_source.location_id)||p.best_source.location_id===ctx.locationId||typeof p.best_source.name!=="string"||!isCount(p.best_source.units)||p.best_source.units===0))invalid("SOURCE");
  if(p.recommendation==="transfer_first"&&(!p.best_source||p.best_source.units<p.need_units||p.need_units===0))invalid("TRANSFER");
  if(p.recommendation==="review_excess"&&p.target_units===null)invalid("TARGET");
  if(p.best_supplier!==null&&(!p.best_supplier||!isId(p.best_supplier.supplier_id)||typeof p.best_supplier.name!=="string"||!Number.isSafeInteger(p.best_supplier.pack_units)||p.best_supplier.pack_units<1||!isCount(p.best_supplier.minimum_units)||(p.best_supplier.lead_days!==null&&!isCount(p.best_supplier.lead_days))))invalid("SUPPLIER");
  last=p.id;
 }
 if(d.has_more_products?(d.products.length!==limit||d.next_cursor!==last||!isId(d.next_cursor)||d.product_count<=d.products.length):(d.next_cursor!==null))invalid("CURSOR");
 for(const w of d.warranties_expiring)if(!w||!isId(w.id)||typeof w.tag!=="string"||typeof w.name!=="string"||!isDate(w.warranty_until))invalid("WARRANTY_ROW");
 for(const t of d.transfers_pending)if(!t||!isId(t.id)||typeof t.product!=="string"||!Number.isInteger(t.unit_scale)||t.unit_scale<0||t.unit_scale>6||!isCount(t.remaining)||!["inbound","outbound"].includes(t.direction))invalid("TRANSFER_ROW");
 for(const c of d.count_differences)if(!c||!isId(c.id)||typeof c.product!=="string"||!Number.isInteger(c.unit_scale)||c.unit_scale<0||c.unit_scale>6||!isCount(c.expected)||!isCount(c.counted)||!Number.isSafeInteger(c.difference)||c.difference!==c.counted-c.expected)invalid("COUNT_ROW");
 for(const x of d.inconsistencies)if(!x||typeof x.product!=="string"||!isCount(x.physical)||!Number.isSafeInteger(x.ledger))invalid("INCONSISTENCY_ROW");
 return d;
}

function appendPage(previous,data,ctx,limit=100){
 validateContext(ctx);
 if(previous&&(previous.context.organizationId!==ctx.organizationId||previous.context.locationId!==ctx.locationId||previous.context.scope!==ctx.scope||previous.complete))invalid("STALE_CONTEXT");
 const after=previous?.nextCursor??null;
 const page=parsePage(data,ctx,after,limit);
 if(previous&&(previous.total!==page.product_count||previous.warrantyAlertDays!==page.warranty_alert_days||previous.localDate!==page.local_date))invalid("RESTART");
 const products=[...(previous?.products??[]),...page.products];
 if(products.length>page.product_count||(!page.has_more_products&&products.length!==page.product_count)||(page.has_more_products&&products.length>=page.product_count))invalid("COVERAGE");
 return {context:{...ctx},products,total:page.product_count,nextCursor:page.next_cursor,complete:!page.has_more_products,warrantyAlertDays:page.warranty_alert_days,localDate:page.local_date,latestAsOf:page.as_of,warranties_expiring:page.warranties_expiring,transfers_pending:page.transfers_pending,count_differences:page.count_differences,inconsistencies:page.inconsistencies};
}
export {parsePage,appendPage};
