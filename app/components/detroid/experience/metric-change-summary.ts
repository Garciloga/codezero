import type {InspectorMetric} from './decision-inspector-model';

export type MetricChangeSummary = {
  total: number;
  increased: number;
  decreased: number;
  unchanged: number;
  unavailable: number;
};

/** Counts directions in the already authorized snapshot rows. No weighted score,
 * "good/bad" judgement, inferred skills or automatic certification. */
export function summarizeObservedMetricChanges(
  metrics: readonly Pick<InspectorMetric, 'before'|'after'|'change'>[],
): MetricChangeSummary {
  const result:MetricChangeSummary={total:0,increased:0,decreased:0,unchanged:0,unavailable:0};
  for(const row of metrics){
    // The server projection bounds the rows at 128; keep this UI defensively bounded too.
    if(result.total===128)break;
    result.total++;
    if(row.before===null||row.after===null||row.change===null||
       !Number.isFinite(row.before)||!Number.isFinite(row.after)||!Number.isFinite(row.change)){
      result.unavailable++;
    } else if(row.change>0){
      result.increased++;
    } else if(row.change<0){
      result.decreased++;
    } else {
      result.unchanged++;
    }
  }
  return result;
}
