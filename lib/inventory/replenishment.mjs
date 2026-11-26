// Nara Inventory Intelligence: explains server-computed, deterministic signals. It recommends; it never buys or moves stock.
import {roundToTerms} from "./purchasing.mjs";
import {fromBaseUnits} from "./lots.mjs";
const isId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const int=v=>Number.isSafeInteger(v)&&v>=0;
const REC=["transfer_first","purchase","review_excess","low_rotation","no_policy","ok"];
const TREND={rising:"Consumo al alza",falling:"Consumo a la baja",stable:"Consumo estable",no_demand:"Sin consumo en 90 días",short_history:"Historial insuficiente (menos de 14 días)"};
function parseReplenishment(d,scope,location){
 if(!d||d.read_only!==true||d.scope!==scope||d.location_id!==location||!Array.isArray(d.products)||d.products.length>200)throw Error("Respuesta de abastecimiento inválida.");
 for(const k of ["warranties_expiring","transfers_pending","count_differences","inconsistencies"])if(!Array.isArray(d[k]))throw Error("Respuesta de abastecimiento inválida.");
 const products=d.products.map(p=>{
  if(!p||!isId(p.id)||typeof p.name!=="string"||typeof p.unit!=="string"||!Number.isInteger(p.unit_scale)||p.unit_scale<0||p.unit_scale>6||![p.physical,p.usable,p.demand_30,p.demand_90,p.need_units].every(int)||!REC.includes(p.recommendation)||!(p.trend in TREND))throw Error("Producto inválido.");
  return p;
 });
 return {...d,products};
}
const fmt=(n,p)=>`${fromBaseUnits(n,p.unit_scale)} ${p.unit}`;
/** Human explanation with the exact source and window used. */
function explain(p){
 const parts=[];
 parts.push(`${TREND[p.trend]}: ${fmt(p.demand_30,p)} en 30 días y ${fmt(p.demand_90,p)} en ${p.history_days??0} días de historial (venta, consumo y surtido; sin ajustes ni traslados).`);
 if(p.daily_demand!=null&&p.days_of_cover!=null)parts.push(`Cobertura: ${p.days_of_cover} días con ${fmt(p.usable,p)} utilizables.`);
 if(p.lead_days!=null)parts.push(`Tiempo de entrega: ${p.lead_days} días${p.safety_units?`; stock de seguridad ${fmt(p.safety_units,p)}`:""}.`);
 if(p.reorder_point!=null)parts.push(`Punto de reorden = demanda diaria × tiempo de entrega + seguridad = ${fmt(p.reorder_point,p)}.`);
 if(p.inbound_purchase||p.inbound_transfer)parts.push(`En camino: ${fmt(p.inbound_purchase,p)} por compras y ${fmt(p.inbound_transfer,p)} por transferencias.`);
 return parts;
}
function recommendation(p){
 const terms=p.best_supplier&&Number.isSafeInteger(p.best_supplier.pack_units)?{pack_units:p.best_supplier.pack_units,minimum_units:p.best_supplier.minimum_units??0}:null;
 switch(p.recommendation){
  case "transfer_first":return {tone:"action",title:"Transferir antes de comprar",text:`${p.best_source.name} tiene ${fmt(p.best_source.units,p)} sobre su objetivo; cubre la necesidad de ${fmt(p.need_units,p)}. Solicita la transferencia en «Transferencias».`};
  case "purchase":{const q=roundToTerms(p.need_units,terms);return {tone:"action",title:"Considerar compra",text:`Necesidad: ${fmt(p.need_units,p)}.${terms?` Con mínimo y empaque de ${p.best_supplier.name}: ${fmt(q,p)}.`:""} Ninguna otra ubicación visible tiene excedente suficiente. Crea la orden en «Compras» si procede.`,quantity:q}}
  case "review_excess":return {tone:"info",title:"Exceso de mercancía",text:`Hay ${fmt(p.usable,p)} utilizables y el objetivo es ${fmt(p.target_units,p)}. Revisa si otra ubicación lo necesita.`};
  case "low_rotation":return {tone:"info",title:"Baja rotación",text:`${fmt(p.physical,p)} sin consumo en al menos 60 días.`};
  case "no_policy":return {tone:"muted",title:"Sin política de reposición",text:"Configura mínimo, objetivo y tiempo de entrega para recibir recomendaciones."};
  default:return {tone:"ok",title:"Sin acción",text:"Existencias dentro de la política."};
 }
}
/** Consumption ranking grouped by unit; quantities of different units are never compared. */
function rankings(products){
 const byUnit=new Map();
 for(const p of products){if(!p.demand_90)continue;const k=p.unit+"|"+p.unit_scale;if(!byUnit.has(k))byUnit.set(k,{unit:p.unit,unitScale:p.unit_scale,items:[]});byUnit.get(k).items.push(p)}
 return [...byUnit.values()].map(g=>({...g,items:g.items.sort((a,b)=>b.demand_90-a.demand_90).slice(0,5)}));
}
/** Counts only the products passed in: with paginated state these are the products
 * loaded so far, so the UI must label them partial until state.complete. */
function summary(d){
 const by=k=>d.products.filter(p=>p.recommendation===k).length;
 return {outOfStock:d.products.filter(p=>p.target_units!=null&&p.usable===0).length,stockoutRisk:d.products.filter(p=>p.stockout_risk===true).length,transferFirst:by("transfer_first"),purchase:by("purchase"),excess:by("review_excess"),lowRotation:by("low_rotation"),
  warranties:d.warranties_expiring.length,transfers:d.transfers_pending.length,counts:d.count_differences.length,inconsistencies:d.inconsistencies.length};
}

// Paginated replenishment contract (inventory_replenishment_page).
// Strict page parser + progressive accumulator. The legacy parseReplenishment
// above stays untouched for callers of the original inventory_replenishment RPC.
// A page is never presented as global coverage: use state.complete for labels.
function invalid(reason){throw new Error("REPLENISHMENT_"+reason)}
function isDate(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v}
function validateContext(c){if(!c||!isId(c.organizationId)||!isId(c.locationId)||!["assets","operations"].includes(c.scope))invalid("CONTEXT");return c}
function parsePage(d,ctx,after=null,limit=100){
 validateContext(ctx);
 if(!Number.isInteger(limit)||limit<1||limit>100||(after!==null&&!isId(after)))invalid("REQUEST");
 if(!d||d.read_only!==true||d.organization_id!==ctx.organizationId||d.scope!==ctx.scope||d.location_id!==ctx.locationId||!int(d.product_count)||typeof d.has_more_products!=="boolean"||!Array.isArray(d.products)||d.products.length>limit||d.products.length>d.product_count||typeof d.as_of!=="string"||!Number.isFinite(Date.parse(d.as_of))||!isDate(d.local_date))invalid("PAGE");
 for(const k of ["warranties_expiring","transfers_pending","count_differences","inconsistencies"])if(!Array.isArray(d[k]))invalid("LIST");
 if(ctx.scope==="assets"?(!Number.isInteger(d.warranty_alert_days)||d.warranty_alert_days<1||d.warranty_alert_days>180):(d.warranty_alert_days!==null||d.warranties_expiring.length!==0))invalid("WARRANTY");
 let last=after;
 for(const p of d.products){
  if(!p||!isId(p.id)||(last!==null&&p.id<=last)||typeof p.name!=="string"||typeof p.sku!=="string"||typeof p.unit!=="string"||typeof p.tracks_lots!=="boolean"||!Number.isInteger(p.unit_scale)||p.unit_scale<0||p.unit_scale>6)invalid("PRODUCT");
  for(const k of ["physical","reserved","usable","demand_30","demand_90","need_units","inbound_purchase","inbound_transfer","position","safety_units","surplus_units"])if(!int(p[k]))invalid("QUANTITY");
  for(const k of ["history_days","minimum_units","target_units","lead_days","reorder_point"])if(p[k]!==null&&!int(p[k]))invalid("POLICY");
  for(const k of ["daily_demand","days_of_cover"])if(p[k]!==null&&!(typeof p[k]==="number"&&Number.isFinite(p[k])&&p[k]>=0))invalid("FORECAST");
  if(!["transfer_first","purchase","review_excess","low_rotation","no_policy","ok"].includes(p.recommendation)||!["rising","falling","stable","no_demand","short_history"].includes(p.trend)||typeof p.stockout_risk!=="boolean")invalid("SIGNAL");
  if(p.best_source!==null&&(!p.best_source||!isId(p.best_source.location_id)||p.best_source.location_id===ctx.locationId||typeof p.best_source.name!=="string"||!int(p.best_source.units)||p.best_source.units===0))invalid("SOURCE");
  if(p.recommendation==="transfer_first"&&(!p.best_source||p.best_source.units<p.need_units||p.need_units===0))invalid("TRANSFER");
  if(p.recommendation==="review_excess"&&p.target_units===null)invalid("TARGET");
  if(p.best_supplier!==null&&(!p.best_supplier||!isId(p.best_supplier.supplier_id)||typeof p.best_supplier.name!=="string"||!Number.isSafeInteger(p.best_supplier.pack_units)||p.best_supplier.pack_units<1||!int(p.best_supplier.minimum_units)||(p.best_supplier.lead_days!==null&&!int(p.best_supplier.lead_days))))invalid("SUPPLIER");
  last=p.id;
 }
 if(d.has_more_products?(d.products.length!==limit||d.next_cursor!==last||!isId(d.next_cursor)||d.product_count<=d.products.length):(d.next_cursor!==null))invalid("CURSOR");
 for(const w of d.warranties_expiring)if(!w||!isId(w.id)||typeof w.tag!=="string"||typeof w.name!=="string"||!isDate(w.warranty_until))invalid("WARRANTY_ROW");
 for(const t of d.transfers_pending)if(!t||!isId(t.id)||typeof t.product!=="string"||!Number.isInteger(t.unit_scale)||t.unit_scale<0||t.unit_scale>6||!int(t.remaining)||!["inbound","outbound"].includes(t.direction))invalid("TRANSFER_ROW");
 for(const c of d.count_differences)if(!c||!isId(c.id)||typeof c.product!=="string"||!Number.isInteger(c.unit_scale)||c.unit_scale<0||c.unit_scale>6||!int(c.expected)||!int(c.counted)||!Number.isSafeInteger(c.difference)||c.difference!==c.counted-c.expected)invalid("COUNT_ROW");
 for(const x of d.inconsistencies)if(!x||typeof x.product!=="string"||!int(x.physical)||!Number.isSafeInteger(x.ledger))invalid("INCONSISTENCY_ROW");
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
export {parseReplenishment,parsePage,appendPage,explain,recommendation,rankings,summary,TREND};
