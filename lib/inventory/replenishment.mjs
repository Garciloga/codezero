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
function summary(d){
 const by=k=>d.products.filter(p=>p.recommendation===k).length;
 return {outOfStock:d.products.filter(p=>p.target_units!=null&&p.usable===0).length,stockoutRisk:d.products.filter(p=>p.stockout_risk===true).length,transferFirst:by("transfer_first"),purchase:by("purchase"),excess:by("review_excess"),lowRotation:by("low_rotation"),
  warranties:d.warranties_expiring.length,transfers:d.transfers_pending.length,counts:d.count_differences.length,inconsistencies:d.inconsistencies.length};
}
export {parseReplenishment,explain,recommendation,rankings,summary,TREND};
