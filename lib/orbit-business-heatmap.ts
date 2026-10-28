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
 // The date range is part of the security-reduced read model contract.
 // Reject malformed/rolled-over dates and mismatched end dates rather than
 // rendering a plausible-looking heatmap for the wrong UTC window.
 const strictDay=(value:string)=>{
  if(typeof value!=='string'||!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)||value.startsWith('0000-'))return null;
  const ms=Date.parse(value+'T00:00:00.000Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value?ms:null;
 };
 const start=strictDay(period.from),end=strictDay(period.to);
 if(start===null||end===null||end-start!==(period.days-1)*86400000)return null;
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
