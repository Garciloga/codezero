import type {InspectorMetric} from './decision-inspector-model';

/** Pure paging of already-authorized simulated metrics. No score or inference. */
export const METRIC_PAGE_SIZE=12;
export function projectMetricPage(
 metrics:readonly InspectorMetric[]|null|undefined,
 requestedPage:number,
){
 const all:readonly InspectorMetric[]=Array.isArray(metrics)?metrics:[];
 const total=all.length;
 const pages=Math.max(1,Math.ceil(total/METRIC_PAGE_SIZE));
 const page=Number.isSafeInteger(requestedPage)?Math.max(0,Math.min(pages-1,requestedPage)):0;
 const start=page*METRIC_PAGE_SIZE;
 const end=Math.min(total,start+METRIC_PAGE_SIZE);
 const items=all.slice(start,end).map(({metric,before,after,change})=>({metric,before,after,change}));
 return {items,total,page,pages,start,end,hasPrevious:page>0,hasNext:page<pages-1};
}
