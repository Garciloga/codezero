import type {OrbitBusinessView} from './orbit-bi-view';

/** A presentation-only, organization-wide comparison.
 * Never accepts BIReport, raw observations, personal records or cohort data.
 * Do not derive new ratios or reconstruct segmentation from trend points. */
export const ORGANIZATION_COMPARISON_KEYS=Object.freeze([
 'daily_active_users','registered_users','activity_events','active_employees'
] as const);

type ComparisonRow={
 key:(typeof ORGANIZATION_COMPARISON_KEYS)[number];
 label:string;unit:string;kind:'snapshot'|'flow';
 current:number|null;previous:number|null;changePct:number|null;
 comparisonStatus:OrbitBusinessView['measures'][number]['status'];
 currentCoverage:string;previousCoverage:string;
};

export function organizationComparisonRows(data:OrbitBusinessView):ComparisonRow[]{
 if(!data||!Array.isArray(data.measures))return [];
 const allowed=new Set<string>(ORGANIZATION_COMPARISON_KEYS);
 const rows:ComparisonRow[]=[];
 const seen=new Set<string>();
 for(const metric of data.measures){
  if(!allowed.has(metric.key)||seen.has(metric.key))return [];
  seen.add(metric.key);
  const number=(v:number|null)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
  const current=number(metric.value),previous=number(metric.previous);
  // Never show "Comparable" when the displayed change is unavailable.
  // This is a defensive presentation status; percentages are NOT recalculated.
  const status=metric.status==='valid'&&current===null?'missing_current'
   :metric.status==='valid'&&previous===null?'missing_previous'
   :metric.status==='valid'&&previous===0?'zero_baseline'
   :metric.status==='valid'&&
     (typeof metric.change!=='number'||!Number.isFinite(metric.change)||metric.change< -100)
    ?'unsafe_ratio':metric.status;
  const valid=status==='valid';
  const coverage=(covered:number|null,expected:number|null)=>{
   const have=number(covered),need=number(expected);
   return have===null||need===null||have>need?null:have+' / '+need;
  };
  const curr=coverage(metric.coveredDays,metric.expectedDays);
  const prev=coverage(metric.previousCoveredDays,metric.previousExpectedDays);
  rows.push({
   key:metric.key as ComparisonRow['key'],label:metric.label,unit:metric.unit,kind:metric.kind,
   current,previous,changePct:valid?metric.change:null,comparisonStatus:status,
   currentCoverage:curr??'—',previousCoverage:prev??'—'
  });
 }
 return rows.length===ORGANIZATION_COMPARISON_KEYS.length?rows:[];
}
