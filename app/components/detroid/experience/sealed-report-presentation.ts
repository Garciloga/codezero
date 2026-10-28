import type {CorporateAnalyticsReport,CorporateMetricKey} from '../../../../lib/detroid/enterprise/analytics';
export const SEALED_METRIC_KEYS=['decisionParticipation','scenarioCompletion','humanReview','trainingCoverage','trainingCompletion'] as const satisfies readonly CorporateMetricKey[];
const exact=(value:unknown,keys:readonly string[]):value is Record<string,unknown>=>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)return false;
 const own=Reflect.ownKeys(value);
 return own.length===keys.length&&own.every(key=>typeof key==='string'&&keys.includes(key)&&!!Object.getOwnPropertyDescriptor(value,key)?.enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key)!,'value'));
};
/** Shape defense for the EXISTING sealed contract. This never authorizes a tenant or computes a rate. */
export function validSealedCorporateReport(value:unknown):value is CorporateAnalyticsReport{
 try{
  if(!exact(value,['contract','organizationId','cohortMonth','basis','privacy','metrics','trends'])||
   value.contract!=='detroid.enterprise.analytics/v1'||value.basis!=='sealed_monthly_creation_cohort'||
   typeof value.organizationId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(value.organizationId)||
   ['__proto__','constructor','prototype'].includes(value.organizationId)||
   typeof value.cohortMonth!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(value.cohortMonth)||
   !exact(value.privacy,['threshold','percentageGranularity','breakdowns'])||value.privacy.threshold!==5||
   value.privacy.percentageGranularity!==10||value.privacy.breakdowns!=='disabled'||
   !exact(value.metrics,SEALED_METRIC_KEYS)||!exact(value.trends,SEALED_METRIC_KEYS))return false;
  const metrics=value.metrics,trends=value.trends;
  return SEALED_METRIC_KEYS.every(key=>{
   const cell=metrics[key],trend=trends[key];
   if(!exact(cell,['status','percent'])||!['up','flat','down','suppressed'].includes(String(trend)))return false;
   if(cell.status==='suppressed')return cell.percent===null&&trend==='suppressed';
   return cell.status==='released'&&typeof cell.percent==='number'&&Number.isInteger(cell.percent)&&cell.percent>0&&cell.percent<100&&cell.percent%10===0;
  });
 }catch{return false;}
}
