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
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000-'))throw Error('INVALID_DAY');
  const time=Date.parse(value+'T00:00:00.000Z');
  if(!Number.isFinite(time)||iso(time)!==value)throw Error('INVALID_DAY');
  return time;
}
export function periodBounds(from,to){
  const start=parseDay(from),end=parseDay(to),days=Math.round((end-start)/DAY)+1;
  if(days<1||days>180)throw Error('INVALID_PERIOD');
  // PostgreSQL has no year zero; never construct an unparseable comparison date.
  const previousStart=start-days*DAY;
  if(previousStart<Date.parse('0001-01-01T00:00:00.000Z'))throw Error('INVALID_PERIOD');
  return {from,to,days,previousFrom:iso(previousStart),previousTo:iso(start-DAY)};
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
/** Validate population consistency for every supplied UTC day and cohort,
 * including previous-window facts not visited by the visible adoption trend.
 * Missing counterparts stay unknown; they do not become zero. */
function validateDailyPopulation(rows){
 const groups=new Map();
 for(const row of rows){
  if(row.metric!=='daily_active_users'&&row.metric!=='registered_users')continue;
  const key=row.day+'|'+row.segment;
  let counts=groups.get(key);
  if(!counts){counts={};groups.set(key,counts);}
  counts[row.metric]=row.value;
 }
 for(const counts of groups.values()){
  if(counts.daily_active_users!==undefined&&counts.registered_users!==undefined&&
     counts.daily_active_users>counts.registered_users)throw Error('INCONSISTENT_ADOPTION_COUNTS');
 }
}
/** One pass converts immutable daily facts into indexed daily totals. */
function safeAdd(left,right){
  const result=left+right;
  if(!Number.isSafeInteger(result))throw Error('UNSAFE_AGGREGATE');
  return result;
}
function indexRows(rows){
 const totals=new Map(),partitions=new Map();
 for(const row of rows){
  if(!partitions.has(row.metric))partitions.set(row.metric,new Set());
  partitions.get(row.metric).add(row.segment);
  for(const segment of [row.segment,'all']){
   const key=row.metric+'|'+segment;
   let days=totals.get(key);if(!days){days=new Map();totals.set(key,days);}
   days.set(row.day,safeAdd(days.get(row.day)??0,row.value));
  }
 }
 return {totals,partitions};
}
/** Missing facts are unknown (not zero). Flows require every UTC day and observed segment. */
function aggregate(index,from,to,metric,segment){
 const totals=index.totals.get(metric+'|'+segment);
 const partitions=segment==='all'?[...(index.partitions.get(metric)??[])]:[segment];
 let value=null,coveredDays=0,asOfDay=null;
 const start=parseDay(from),end=parseDay(to);
 for(let day=start;day<=end;day+=DAY){
  const date=iso(day);
  if(!totals?.has(date)||partitions.some(p=>!index.totals.get(metric+'|'+p)?.has(date)))continue;
  const count=totals.get(date);
  value=MEASURES[metric].kind==='snapshot'?count:safeAdd(value??0,count);
  coveredDays++;asOfDay=date;
 }
 const expectedDays=Math.round((end-start)/DAY)+1;
 if(MEASURES[metric].kind==='flow'&&coveredDays!==expectedDays)value=null;
 return {value,coveredDays,expectedDays,asOfDay};
}
function bucket(index,from,to,metric,segment){return aggregate(index,from,to,metric,segment).value;}
function adoption(index,day,segment){
  const active=bucket(index,day,day,'daily_active_users',segment);
  const registered=bucket(index,day,day,'registered_users',segment);
  if(active===null||registered===null)return null;
  if(segment==='all'){
    // The numerator and denominator must refer to exactly the same cohorts.
    // Independent all-segment aggregation alone cannot certify this.
    const present=metric=>[...(index.partitions.get(metric)??[])].filter(s=>
      index.totals.get(metric+'|'+s)?.has(day));
    const cohortsActive=present('daily_active_users');
    const cohortsRegistered=new Set(present('registered_users'));
    if(cohortsActive.length!==cohortsRegistered.size||
       cohortsActive.some(s=>!cohortsRegistered.has(s)))return null;
    // A bad cohort cannot be masked by valid counts from another cohort.
    for(const cohort of cohortsActive){
      const a=index.totals.get('daily_active_users|'+cohort).get(day);
      const r=index.totals.get('registered_users|'+cohort).get(day);
      if(a>r)throw Error('INCONSISTENT_ADOPTION_COUNTS');
    }
  }
  if(active>registered)throw Error('INCONSISTENT_ADOPTION_COUNTS');
  // Zero registrations with zero activity is unknown, not 0% or a division by zero.
  if(registered===0)return null;
  // Exact one-decimal percentage. The result stays in [0,100].
  const numerator=BigInt(active)*1000n;
  const divisor=BigInt(registered);
  return Number((numerator*2n+divisor)/(2n*divisor))/10;
}
/** Availability diagnostics are derived from already tenant-scoped aggregates. */
export function assessBIQuality(measures,adoption,asOfDay){
 const missingMeasures=measures.filter(m=>m.value===null).map(m=>m.key);
 const flowMeasures=measures.filter(m=>m.kind==='flow');
 const incompleteFlows=flowMeasures.filter(m=>m.coveredDays<m.expectedDays).map(m=>m.key);
 const incompletePreviousFlows=flowMeasures.filter(m=>m.previousCoveredDays<m.previousExpectedDays).map(m=>m.key);
 const staleSnapshots=measures.filter(m=>m.kind==='snapshot'&&m.value!==null&&m.asOfDay!==asOfDay).map(m=>m.key);
 const notComparableMeasures=measures.filter(m=>m.comparisonStatus!=='valid').map(m=>m.key);
 return {
  availableMeasures:measures.length-missingMeasures.length,
  totalMeasures:measures.length,
  missingMeasures,
  incompleteFlows,
  incompletePreviousFlows,
  totalFlows:flowMeasures.length,
  completeCurrentFlows:flowMeasures.length-incompleteFlows.length,
  completePreviousFlows:flowMeasures.length-incompletePreviousFlows.length,
  staleSnapshots,
  comparableMeasures:measures.length-notComparableMeasures.length,
  notComparableMeasures,
  adoptionAvailable:adoption.value!==null
 };
}
/** Exact 0.1%-resolution change, rounded like Math.round (ties toward +infinity).
 * The numerator remains BigInt until the rounded tenth fits in a safe JS integer.
 * Return null instead of imprecise huge percentages. */
export function preciseChangePercent(value,previous){
 if(!Number.isSafeInteger(value)||value<0||!Number.isSafeInteger(previous)||previous<=0)throw Error('INVALID_CHANGE_INPUT');
 const numerator=(BigInt(value)-BigInt(previous))*1000n;
 const denominator=BigInt(previous);
 let rounded=numerator/denominator;
 const remainder=numerator%denominator;
 if(remainder>0n&&remainder*2n>=denominator)rounded++;
 if(remainder<0n&&(-remainder)*2n>denominator)rounded--;
 if(rounded>BigInt(Number.MAX_SAFE_INTEGER)||rounded< -BigInt(Number.MAX_SAFE_INTEGER))return null;
 return Number(rounded)/10;
}
export function generateReport(input,{organizationId,from,to,segment='all',source='simulated'}){
  if(typeof organizationId!=='string'||!organizationId)throw Error('INVALID_ORGANIZATION');
  if(!['simulated','live'].includes(source))throw Error('INVALID_SOURCE');
  const bounds=periodBounds(from,to);
  const rows=validateRows(input,organizationId);
  validateDailyPopulation(rows);
  // Accept only the two required windows; a misbehaving producer must not
  // poison completeness/segments with unrelated historical observations.
  if(rows.some(r=>r.day<bounds.previousFrom||r.day>to))throw Error('OUT_OF_RANGE_ROW');
  // "overall" is a complete certified total, never an additive cohort.
  // Mixing it with segmented rows would double count business metrics.
  const names=new Set(rows.map(r=>r.segment));
  if(names.has('overall')&&names.size>1)throw Error('MIXED_OVERALL_SEGMENTS');
  const index=indexRows(rows);
  const segments=[...new Set(rows.map(r=>r.segment))].sort();
  if(segment!=='all'&&!segments.includes(segment))throw Error('INVALID_SEGMENT_FILTER');
  const measures=MEASURE_KEYS.map(key=>{
    const current=aggregate(index,from,to,key,segment);
    const prior=aggregate(index,bounds.previousFrom,bounds.previousTo,key,segment);
    const value=current.value,previous=prior.value;
    const kind=MEASURES[key].kind;
    // Snapshot deltas are only comparable when both observations match
    // their respective period closing dates.
    let comparisonStatus=value===null?'missing_current'
      :previous===null?'missing_previous'
      :kind==='snapshot'&&current.asOfDay!==to?'stale_current'
      :kind==='snapshot'&&prior.asOfDay!==bounds.previousTo?'stale_previous'
      :previous===0?'zero_baseline':'valid';
    const calculated=comparisonStatus==='valid'?preciseChangePercent(value,previous):null;
    if(comparisonStatus==='valid'&&calculated===null)comparisonStatus='unsafe_ratio';
    const changePct=calculated;
    return {key,label:MEASURES[key].label,unit:MEASURES[key].unit,domain:MEASURES[key].domain,kind,value,previous,changePct,comparisonStatus,
      coveredDays:current.coveredDays,expectedDays:current.expectedDays,asOfDay:current.asOfDay,
      previousCoveredDays:prior.coveredDays,previousExpectedDays:prior.expectedDays,previousAsOfDay:prior.asOfDay};
  });
  const days=Array.from({length:bounds.days},(_,i)=>iso(parseDay(from)+i*DAY));
  const trend=days.map(day=>({
    day,
    values:Object.fromEntries(MEASURE_KEYS.map(key=>[key,bucket(index,day,day,key,segment)])),
    adoptionRatePct:adoption(index,day,segment)
  }));
  const last=trend.at(-1);
  const priorDate=bounds.previousTo;
  const adoptionCurrent=last?.adoptionRatePct??null;
  const adoptionPrevious=adoption(index,priorDate,segment);
  const adoptionChangePp=adoptionCurrent===null||adoptionPrevious===null?null:Math.round((adoptionCurrent-adoptionPrevious)*10)/10;
  const breakdown=(segment==='all'?segments:[segment]).map(name=>({
    segment:name,values:Object.fromEntries(MEASURE_KEYS.map(key=>[key,bucket(index,from,to,key,name)]))
  }));
  const adoptionSummary={value:adoptionCurrent,previous:adoptionPrevious,changePp:adoptionChangePp};
  const quality=assessBIQuality(measures,adoptionSummary,to);
  return {organizationId,source,bounds,selectedSegment:segment,segments,measures,
    adoption:adoptionSummary,quality,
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
    const n=((Math.floor(day/DAY)%365)+365)%365;
    for(let s=0;s<segments.length;s++){
      const values=valuesFor(n,s);
      for(const metric of MEASURE_KEYS)rows.push({organization_id:organizationId,day:iso(day),segment:segments[s],metric,value:values[metric]});
    }
  }
  return rows;
}
