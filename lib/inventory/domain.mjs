// Pure domain rules; persistence and authorization must be provided by server-side integration.
// Quantities are integers in the configured smallest base unit; event order is authoritative.
function requireId(value,label){if(typeof value!=="string"||!value.trim()||value!==value.trim())throw new Error("invalid "+label);return value}

function units(value,label="quantity"){if(!Number.isSafeInteger(value)||value<=0)throw new Error("invalid "+label);return value}

function nonnegative(value,label){if(!Number.isSafeInteger(value)||value<0)throw new Error("invalid "+label);return value}

function add(a,b){const n=a+b;if(!Number.isSafeInteger(n)||n<0)throw new Error("negative or unsafe stock");return n}

function key(...values){return JSON.stringify(values)}

function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value!==null&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value}

function envelope(tenant,event){requireId(tenant,"tenant");if(!event||event.tenant!==tenant)throw new Error("tenant mismatch");requireId(event.id,"event id");requireId(event.actor,"actor");requireId(event.reason,"reason");if(typeof event.at!=="string"||!Number.isFinite(Date.parse(event.at)))throw new Error("invalid event time")}

function replayStock(tenant,events){
 const balances=new Map(),reservations=new Map(),transfers=new Map(),seen=new Map();
 const bucket=(sku,location,lot)=>{const k=key(sku,location,lot);if(!balances.has(k))balances.set(k,{sku,location,lot,physical:0,reserved:0});return balances.get(k)};
 const available=b=>b.physical-b.reserved;
 for(const e of events){
  envelope(tenant,e);const signature=JSON.stringify(canonical(e));if(seen.has(e.id)){if(seen.get(e.id)!==signature)throw new Error("idempotency conflict");continue}seen.set(e.id,signature);
  const sku=requireId(e.sku,"sku"),location=requireId(e.location,"location"),lot=e.lot==null?null:requireId(e.lot,"lot"),q=units(e.quantity),b=bucket(sku,location,lot);
  const scope=key(sku,location,lot);
  switch(e.kind){
   case "receive":case "customer_return":case "adjust_in":b.physical=add(b.physical,q);break;
   case "consume":case "sale":case "waste":case "supplier_return":case "adjust_out":
    if(q>available(b))throw new Error("insufficient available stock");b.physical=add(b.physical,-q);break;
   case "production":{
    requireId(e.production,"production");if(q>available(b))throw new Error("insufficient available stock");b.physical=add(b.physical,-q);break}
   case "kit_reversal":{
    requireId(e.production,"production");b.physical=add(b.physical,q);break}
   case "reserve":{
    const id=requireId(e.reservation,"reservation");if(reservations.has(id))throw new Error("reservation already exists");if(q>available(b))throw new Error("insufficient available stock");b.reserved=add(b.reserved,q);reservations.set(id,{scope,remaining:q});break}
   case "release":case "fulfill":{
    const r=reservations.get(requireId(e.reservation,"reservation"));if(!r||r.scope!==scope||q>r.remaining)throw new Error("invalid reservation");r.remaining=add(r.remaining,-q);b.reserved=add(b.reserved,-q);if(e.kind==="fulfill")b.physical=add(b.physical,-q);break}
   case "dispatch":{
    const id=requireId(e.transfer,"transfer"),destination=requireId(e.destination,"destination");if(destination===location||transfers.has(id))throw new Error("invalid transfer");if(q>available(b))throw new Error("insufficient available stock");b.physical=add(b.physical,-q);transfers.set(id,{sku,lot,source:location,destination,remaining:q});break}
   case "transfer_receive":{
    const t=transfers.get(requireId(e.transfer,"transfer"));if(!t||t.sku!==sku||t.lot!==lot||t.destination!==location||q>t.remaining)throw new Error("invalid transfer receipt");t.remaining=add(t.remaining,-q);b.physical=add(b.physical,q);break}
   default:throw new Error("unknown stock event");
  }
  if(b.reserved>b.physical)throw new Error("reserved stock exceeds physical");
 }
 return {balances:Array.from(balances.values(),b=>({...b,available:available(b)})),transfers:Array.from(transfers,([id,t])=>({id,...t})),reservations:Array.from(reservations,([id,r])=>({id,...r})),eventCount:seen.size};
}

function replayAsset(tenant,asset,events){
 requireId(tenant,"tenant");requireId(asset,"asset");
 let state=null;const seen=new Map();
 for(const e of events){
  envelope(tenant,e);if(e.asset!==asset)throw new Error("asset mismatch");
  const signature=JSON.stringify(canonical(e));if(seen.has(e.id)){if(seen.get(e.id)!==signature)throw new Error("idempotency conflict");continue}seen.set(e.id,signature);
  const condition=e.condition;
  if(condition!==undefined&&!["new","good","fair","damaged","lost","maintenance"].includes(condition))throw new Error("invalid condition");
  if(e.kind==="register"){
   if(state)throw new Error("already registered");
   state={tenant,asset,status:"stored",condition:condition??"good",location:requireId(e.location,"location"),custodian:null,loanDue:null,version:1};continue;
  }
  if(!state||state.status==="retired")throw new Error("asset unavailable");
  if(e.expectedVersion!==state.version)throw new Error("stale asset version");
  switch(e.kind){
   case "assign":case "loan":
    if(state.status!=="stored"||["lost","maintenance","damaged"].includes(state.condition))throw new Error("asset not assignable");
    if(condition!==undefined)throw new Error("report condition separately");
    state={...state,status:e.kind==="loan"?"loaned":"assigned",custodian:requireId(e.custodian,"custodian"),location:requireId(e.location,"location"),loanDue:e.kind==="loan"?e.due:null};
    if(e.kind==="loan"&&(typeof e.due!=="string"||!Number.isFinite(Date.parse(e.due))||Date.parse(e.due)<=Date.parse(e.at)))throw new Error("invalid loan deadline");break;
   case "return":
    if(!["assigned","loaned"].includes(state.status)||e.custodian!==state.custodian)throw new Error("invalid custody return");
    if(condition===undefined)throw new Error("return condition required");
    state={...state,status:"stored",custodian:null,loanDue:null,location:requireId(e.location,"location"),condition};break;
   case "relocate":
    if(state.status!=="stored")throw new Error("return before relocation");
    state={...state,location:requireId(e.location,"location")};break;
   case "condition":
    if(condition===undefined)throw new Error("condition required");state={...state,condition};break;
   case "retire":
    if(state.status!=="stored")throw new Error("return before retirement");
    requireId(e.approval,"approval reference");state={...state,status:"retired"};break;
   default:throw new Error("unknown asset event");
  }
  state={...state,version:add(state.version,1)};
 }
 return state;
}

function recommendReplenishment(input){
 const {available,inbound,leadDays,safetyStock,targetStock,packSize,minimumOrder,observedDays,demandUnits}=input;
 for(const [label,v] of Object.entries({available,inbound,leadDays,safetyStock,targetStock,minimumOrder,observedDays,demandUnits}))nonnegative(v,label);
 units(packSize,"pack size");const position=add(available,inbound);
 if(observedDays===0){if(demandUnits!==0)throw new Error("demand without observation period");return {status:"insufficient_history",position,dailyDemand:null,coverageDays:null,reorderPoint:null,suggestedQuantity:null}}
 const dailyDemand=demandUnits/observedDays;
 const reorderPoint=Math.ceil(dailyDemand*leadDays+safetyStock);
 nonnegative(reorderPoint,"reorder point");
 const coverageDays=dailyDemand===0?null:available/dailyDemand;
 const goal=Math.max(targetStock,reorderPoint);
 const shortage=Math.max(0,goal-position);
 const suggestedQuantity=position<=reorderPoint&&shortage>0?Math.ceil(Math.max(shortage,minimumOrder)/packSize)*packSize:0;
 nonnegative(suggestedQuantity,"suggested quantity");
 return {status:suggestedQuantity>0?"reorder":dailyDemand===0?"no_observed_demand":"sufficient",position,dailyDemand,coverageDays,reorderPoint,suggestedQuantity};
}

export { replayStock, replayAsset, recommendReplenishment };
