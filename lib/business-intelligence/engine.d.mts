export type MeasureKey =
  'daily_active_users'|'registered_users'|'activity_events'|'active_customers'|'active_employees'|
  'tickets_created'|'tickets_resolved'|'revenue_cents'|'paid_subscriptions';
export type DailyMeasure={organization_id:string;day:string;segment:string;metric:MeasureKey;value:number};
export type MeasureSummary={key:MeasureKey;label:string;unit:string;domain:string;kind:'flow'|'snapshot';value:number|null;previous:number|null;changePct:number|null;comparisonStatus:'valid'|'missing_current'|'missing_previous'|'stale_current'|'stale_previous'|'zero_baseline'|'unsafe_ratio';coveredDays:number;expectedDays:number;asOfDay:string|null;previousCoveredDays:number;previousExpectedDays:number;previousAsOfDay:string|null};
export type TrendPoint={day:string;values:Record<MeasureKey,number|null>;adoptionRatePct:number|null};
export type BIQuality={
 availableMeasures:number;totalMeasures:number;missingMeasures:MeasureKey[];
 incompleteFlows:MeasureKey[];incompletePreviousFlows:MeasureKey[];staleSnapshots:MeasureKey[];
 totalFlows:number;completeCurrentFlows:number;completePreviousFlows:number;
 comparableMeasures:number;notComparableMeasures:MeasureKey[];
 adoptionAvailable:boolean;
};
export type BIReport={
 organizationId:string;source:'simulated'|'live';
 bounds:{from:string;to:string;days:number;previousFrom:string;previousTo:string};
 selectedSegment:string;segments:string[];measures:MeasureSummary[];
 adoption:{value:number|null;previous:number|null;changePp:number|null};
 quality:BIQuality;
 trend:TrendPoint[];breakdown:{segment:string;values:Record<MeasureKey,number|null>}[];
 observations:DailyMeasure[];generatedAt:string;
};
export const MEASURES: Readonly<Record<MeasureKey,{label:string;kind:'flow'|'snapshot';unit:string;domain:string}>>;
export const MEASURE_KEYS:readonly MeasureKey[];
export function parseDay(value:unknown):number;
export function periodBounds(from:string,to:string):BIReport['bounds'];
export function validateRows(rows:unknown,organizationId:string):DailyMeasure[];
export function simulatedRows(organizationId:string,from:string,to:string):DailyMeasure[];
export function generateReport(rows:unknown,options:{organizationId:string;from:string;to:string;segment?:string;source?:'simulated'|'live'}):BIReport;

export function assessBIQuality(measures:MeasureSummary[],adoption:BIReport['adoption'],asOfDay:string):BIQuality;

export function preciseChangePercent(value:number,previous:number):number|null;
