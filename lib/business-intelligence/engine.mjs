/**
 * Garciloga BI v1: pure, tenant-scoped, deterministic rollups.
 * Contract: one non-negative daily value per (organization,day,segment,metric).
 * Segments MUST be mutually exclusive for additive aggregation.
 */
export const MEASURES = Object.freeze({
  daily_active_users: {label:'Usuarios activos diarios', kind:'snapshot', unit:'users', domain:'usage'},
  registered_users: {label:'Usuarios registrados', kind:'snapshot', unit:'users', domain:'usage'},
  activity_events: {label:'Eventos de actividad', kind:'flow', unit:'events', domain:'usage'},
  active_customers: {label:'Clientes activos', kind:'snapshot', unit:'customers', domain:'customers'},
  active_employees: {label:'Empleados activos', kind:'snapshot', unit:'employees', domain:'workforce'},
  tickets_created: {label:'Tickets creados', kind:'flow', unit:'tickets', domain:'support'},
  tickets_resolved: {label:'Tickets resueltos', kind:'flow', unit:'tickets', domain:'support'},
  revenue_cents: {label:'Ingresos confirmados (centavos MXN)', kind:'flow', unit:'MXN_cents', domain:'billing'},
  paid_subscriptions: {label:'Suscripciones de pago activas', kind:'snapshot', unit:'subscriptions', domain:'billing'}
});
export const MEASURE_KEYS=Object.freeze(Object.keys(MEASURES));
const DAY=86400000;
const iso=(time)=>new Date(time).toISOString().slice(0,10);
export function parseDay(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('INVALID_DAY');
  const time=Date.parse(value+'T00:00:00.000Z');
  if(!Number.isFinite(time)||iso(time)!==value)throw Error('INVALID_DAY');
  return time;
}
export function periodBounds(from,to){
  const start=parseDay(from),end=parseDay(to),days=Math.round((end-start)/DAY)+1;
  if(days<1||days>180)throw Error('INVALID_PERIOD');
  return {from,to,days,previousFrom:iso(start-days*DAY),previousTo:iso(start-DAY)};
}
export function validateRows(rows,organizationId){
  if(!Array.isArray(rows)||rows.length>30000)throw Error('INVALID_DATASET');
  const seen=new Set();
  return rows.map(row=>{
    if(!row||row.organization_id!==organizationId)throw Error('TENANT_SCOPE_VIOLATION');
    parseDay(row.day);
    if(!Object.hasOwn(MEASURES,row.metric))throw Error('UNSUPPORTED_MEASURE');
    if(typeof row.segment!=='string'||!/^[a-z0-9_-]{1,32}$/.test(row.segment)||row.segment==='all')throw Error('INVALID_SEGMENT');
    if(!Number.isSafeInteger(row.value)||row.value<0)throw Error('INVALID_VALUE');
    const key=[row.day,row.metric,row.segment].join('|');
    if(seen.has(key))throw Error('DUPLICATE_DAILY_MEASURE');
    seen.add(key);
    return {organization_id:row.organization_id,day:row.day,metric:row.metric,segment:row.segment,value:row.value};
  });
}
function bucket(rows,from,to,metric,segment){
  const filtered=rows.filter(r=>r.day>=from&&r.day<=to&&r.metric===metric&&(segment==='all'||r.segment===segment));
  if(!filtered.length)return null;
  if(MEASURES[metric].kind==='flow')return filtered.reduce((sum,r)=>sum+r.value,0);
  const last=filtered.reduce((s,r)=>r.day>s?r.day:s,from);
  return filtered.filter(r=>r.day===last).reduce((sum,r)=>sum+r.value,0);
}
function adoption(rows,day,segment){
  const active=bucket(rows,day,day,'daily_active_users',segment);
  const registered=bucket(rows,day,day,'registered_users',segment);
  return active===null||registered===null||registered===0?null:Math.round(active/registered*1000)/10;
}
export function generateReport(input,{organizationId,from,to,segment='all',source='simulated'}){
  if(typeof organizationId!=='string'||!organizationId)throw Error('INVALID_ORGANIZATION');
  if(!['simulated','live'].includes(source))throw Error('INVALID_SOURCE');
  const bounds=periodBounds(from,to);
  const rows=validateRows(input,organizationId);
  const segments=[...new Set(rows.map(r=>r.segment))].sort();
  if(segment!=='all'&&!segments.includes(segment))throw Error('INVALID_SEGMENT_FILTER');
  const measures=MEASURE_KEYS.map(key=>{
    const value=bucket(rows,from,to,key,segment);
    const previous=bucket(rows,bounds.previousFrom,bounds.previousTo,key,segment);
    const changePct=value===null||previous===null||previous===0?null:Math.round((value-previous)/previous*1000)/10;
    return {key,label:MEASURES[key].label,unit:MEASURES[key].unit,domain:MEASURES[key].domain,kind:MEASURES[key].kind,value,previous,changePct};
  });
  const days=Array.from({length:bounds.days},(_,i)=>iso(parseDay(from)+i*DAY));
  const trend=days.map(day=>({
    day,
    values:Object.fromEntries(MEASURE_KEYS.map(key=>[key,bucket(rows,day,day,key,segment)])),
    adoptionRatePct:adoption(rows,day,segment)
  }));
  const last=trend.at(-1);
  const priorDate=bounds.previousTo;
  const adoptionCurrent=last?.adoptionRatePct??null;
  const adoptionPrevious=adoption(rows,priorDate,segment);
  const adoptionChangePp=adoptionCurrent===null||adoptionPrevious===null?null:Math.round((adoptionCurrent-adoptionPrevious)*10)/10;
  const breakdown=segments.map(name=>({
    segment:name,values:Object.fromEntries(MEASURE_KEYS.map(key=>[key,bucket(rows,from,to,key,name)]))
  }));
  return {organizationId,source,bounds,selectedSegment:segment,segments,measures,
    adoption:{value:adoptionCurrent,previous:adoptionPrevious,changePp:adoptionChangePp},
    trend,breakdown,
    observations:rows.filter(r=>r.day>=from&&r.day<=to&&(segment==='all'||r.segment===segment)),
    generatedAt:new Date().toISOString()};
}
/** Deterministic synthetic dataset for UI previews; NEVER evidence of live business performance. */
export function simulatedRows(organizationId,from,to){
  const bounds=periodBounds(from,to),start=parseDay(bounds.previousFrom),end=parseDay(to);
  const rows=[];
  const segments=['segment_a','segment_b'];
  const valuesFor=(n,s)=>({
    daily_active_users:12+((n*7+s*3)%13),
    registered_users:50+s*10+Math.floor(n/9),
    activity_events:25+((n*13+s*7)%41),
    active_customers:7+s+Math.floor(n/25),
    active_employees:20+s*5+Math.floor(n/40),
    tickets_created:(n+s*2)%5,
    tickets_resolved:(n+s)%4,
    revenue_cents:((n+s)%6===0?0:149900+(n%5)*10000),
    paid_subscriptions:5+s+Math.floor(n/30)
  });
  for(let day=start;day<=end;day+=DAY){
    const n=Math.floor(day/DAY)%365;
    for(let s=0;s<segments.length;s++){
      const values=valuesFor(n,s);
      for(const metric of MEASURE_KEYS)rows.push({organization_id:organizationId,day:iso(day),segment:segments[s],metric,value:values[metric]});
    }
  }
  return rows;
}
