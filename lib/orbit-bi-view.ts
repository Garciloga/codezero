import {periodBounds,type BIReport,type MeasureSummary} from './business-intelligence/engine.mjs';

const DEFINITIONS=[
 ['daily_active_users','Usuarios activos al corte','personas','snapshot'],
 ['registered_users','Usuarios registrados al corte','personas','snapshot'],
 ['activity_events','Eventos de actividad','eventos','flow'],
 ['active_employees','Personas activas en plantilla','personas','snapshot'],
] as const;
export const BI_COMPARISON_REASONS={
 valid:'Comparable',missing_current:'Sin datos actuales',missing_previous:'Sin datos anteriores',
 stale_current:'Corte actual desactualizado',stale_previous:'Corte anterior desactualizado',
 zero_baseline:'Base anterior igual a cero',unsafe_ratio:'Variación fuera del rango de precisión seguro',
} as const;
const count=(value:unknown):number|null=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
const day=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;

/** Presentation only, after loadBIReport reauthorizes the organization. No aggregation,
 * segment inference, comparison recalculation, source fallback or raw-row serialization. */
export function orbitBusinessView(report:BIReport,organizationId:string){
 if(report.source!=='live'||report.organizationId!==organizationId||report.selectedSegment!=='all')return null;
 let period:BIReport['bounds'];
 try{period=periodBounds(report.bounds.from,report.bounds.to);}catch{return null;}
 if(period.days!==report.bounds.days||period.previousFrom!==report.bounds.previousFrom||period.previousTo!==report.bounds.previousTo)return null;
 const measures=DEFINITIONS.map(([key,label,unit,kind])=>{
  const matches=report.measures.filter(m=>m.key===key);
  const metric=matches.length===1&&matches[0].kind===kind?matches[0]:undefined;
  const value=count(metric?.value),previous=count(metric?.previous);
  let status:MeasureSummary['comparisonStatus']=metric&&Object.hasOwn(BI_COMPARISON_REASONS,metric.comparisonStatus)?metric.comparisonStatus:'missing_current';
  // Keep the overview cards and Trends table consistent if an upstream BI
  // adapter incorrectly marks an impossible percentage as comparable.
  if(status==='valid'){
   if(value===null)status='missing_current';
   else if(previous===null)status='missing_previous';
   else if(previous===0)status='zero_baseline';
   else if(typeof metric?.changePct!=='number'||!Number.isFinite(metric.changePct)||metric.changePct< -100)
    status='unsafe_ratio';
  }
  const change=status==='valid'&&typeof metric?.changePct==='number'?metric.changePct:null;
  return {key,label,unit,kind,value,previous,change,status,
   coveredDays:count(metric?.coveredDays),expectedDays:count(metric?.expectedDays),
   previousCoveredDays:count(metric?.previousCoveredDays),previousExpectedDays:count(metric?.previousExpectedDays),
   asOfDay:day(metric?.asOfDay)?metric.asOfDay:null,previousAsOfDay:day(metric?.previousAsOfDay)?metric.previousAsOfDay:null};
 });
 // A duplicated date cannot be plotted as two independent daily observations.
 if(report.trend.length!==period.days)return null;
 const days=new Set<string>();
 for(const point of report.trend){if(!day(point.day)||point.day<period.from||point.day>period.to||days.has(point.day))return null;days.add(point.day);}
 const trend=report.trend.map(point=>({day:point.day,values:Object.fromEntries(DEFINITIONS.map(([key])=>[key,count(point.values[key])]))})).sort((a,b)=>a.day.localeCompare(b.day));
 const query=new URLSearchParams({from:period.from,to:period.to,segment:'all',mode:'live'}).toString();
 const exportBase='/api/bi/'+encodeURIComponent(organizationId)+'/export?'+query;
 return {period,measures,trend,
  reportHref:'/bi/'+encodeURIComponent(organizationId)+'?'+query,
  exports:[['Resumen CSV','csv','summary'],['Resumen Excel','xlsx','summary'],['Tendencia CSV','csv','trend'],['Tendencia Excel','xlsx','trend']].map(([label,format,scope])=>({label,href:exportBase+'&format='+format+'&scope='+scope}))};
}
export type OrbitBusinessView=NonNullable<ReturnType<typeof orbitBusinessView>>;
