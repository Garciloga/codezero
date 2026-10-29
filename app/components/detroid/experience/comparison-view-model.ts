import type {SavedComparison} from './comparison-projection';
export type ComparisonFilter='all'|'changed'|'route_only';
/** Operates on already authorized, redacted nodes; preserves their recorded order. */
export function comparisonRows(rows:SavedComparison['nodes'],filter:ComparisonFilter){
 return filter==='changed'?rows.filter(row=>row.differences.choiceChanged===true):
  filter==='route_only'?rows.filter(row=>row.presence!=='both'):rows;
}
/** Shared zero-centered scale for one metric in two attempts. It is not a success percentage. */
export function comparisonMetricBars(left:number,right:number){
 if(!Number.isFinite(left)||!Number.isFinite(right))return null;
 const max=Math.max(1,Math.abs(left),Math.abs(right));
 const bar=(value:number)=>{const width=Math.abs(value)/max*48;return {left:value<0?50-width:50,width};};
 return {left:bar(left),right:bar(right)};
}
