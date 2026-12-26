import type {InspectorMetric} from './decision-inspector-model';
export type RiskDirection = 'increased'|'decreased'|'unchanged'|'unavailable';

/** Direction of the observed narrative risk balance, not an assessment of actual
 * personal risk, success, competency or professional performance. */
export function riskDirection(row: Pick<InspectorMetric,'before'|'after'|'change'> | null): RiskDirection {
  if(!row||row.before===null||row.after===null||row.change===null||
   !Number.isFinite(row.before)||!Number.isFinite(row.after)||!Number.isFinite(row.change))return 'unavailable';
  return row.change>0?'increased':row.change<0?'decreased':'unchanged';
}
