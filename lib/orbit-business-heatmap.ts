import type {OrbitBusinessView} from './orbit-bi-view';

export type OrganizationHeatmapLevel=0|1|2|3|4|null;
export type OrganizationHeatmapCell={day:string;level:OrganizationHeatmapLevel};

/** Org-wide relative activity pattern from the ALREADY authorized BI trend.
 * No cohorts, employee identifiers, events, private decisions or extra reads.
 * Relative bands are only comparable inside the selected UTC date window.
 * This is NOT a privacy-approved group/team heatmap. */
export function organizationActivityHeatmap(data:OrbitBusinessView):
 {cells:OrganizationHeatmapCell[];observedDays:number}|null{
 const trend=data?.trend;
 const period=data?.period;
 if(!period||!Array.isArray(trend)||!Number.isSafeInteger(period.days)||
  period.days<1||period.days>180||trend.length!==period.days)return null;
 const start=Date.parse(period.from+'T00:00:00.000Z');
 if(!Number.isFinite(start))return null;
 const values:(number|null)[]=[];
 for(const [index,point] of trend.entries()){
  const expected=new Date(start+index*86400000).toISOString().slice(0,10);
  if(!point||point.day!==expected)return null;
  const current=point.values?.activity_events;
  values.push(typeof current==='number'&&Number.isSafeInteger(current)&&current>=0
   ?current:null);
 }
 const max=Math.max(0,...values.map(value=>value??0));
 const cells=trend.map((point,index)=>{
  const current=values[index];
  const level:OrganizationHeatmapLevel=current===null?null:current===0?0:
   Math.min(4,Math.max(1,Math.ceil(current/max*4))) as 1|2|3|4;
  return {day:point.day,level};
 });
 return {cells,observedDays:values.filter(value=>value!==null).length};
}
