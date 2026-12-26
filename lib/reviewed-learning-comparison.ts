import {compareReviewedEvidence,type LearningComparison} from './assessment-90day-comparison.ts';
import {ACTIVITY_WEIGHTS,type CompetencyEvidence} from './competency-matrix.ts';
const DAY=86400000;
/** Uses only the viewer-authorized history. Repeated cases and future records never qualify. */
export function reviewedLearningComparison(history:CompetencyEvidence[],userId:string,organizationId:string|null,now:number):LearningComparison{
 const eligible=history.filter(e=>e.user_id===userId&&e.organization_id===organizationId&&
  (e.review_source==='manager'||e.review_source==='admin')&&e.assistance==='independent'&&
  Array.isArray(e.critical_errors)&&!e.critical_errors.length&&e.kind in ACTIVITY_WEIGHTS&&e.kind!=='exercise'&&
  typeof e.independent_key==='string'&&e.independent_key.length>0&&Number.isFinite(Date.parse(e.observed_at))&&Date.parse(e.observed_at)<=now)
  .sort((a,b)=>Date.parse(a.observed_at)-Date.parse(b.observed_at)||a.id.localeCompare(b.id));
 if(!eligible.length)return {status:'unavailable',reason:'missing_review',rows:[]};
 const start=Date.parse(eligible[0].observed_at);
 const baseline=eligible.filter(e=>Date.parse(e.observed_at)<start+30*DAY);
 const last=Math.max(...baseline.map(e=>Date.parse(e.observed_at)));
 if(now<last+90*DAY)return {status:'unavailable',reason:'waiting_90_days',rows:[]};
 const beforeKeys=new Set(baseline.map(e=>e.independent_key));
 const after=eligible.filter(e=>Date.parse(e.observed_at)>=last+90*DAY&&!beforeKeys.has(e.independent_key));
 if(!after.length)return {status:'unavailable',reason:'insufficient_independent_cases',rows:[]};
 const followStart=Date.parse(after[0].observed_at),followup=after.filter(e=>Date.parse(e.observed_at)<followStart+30*DAY);
 if(baseline.length>400||followup.length>400)return {status:'unavailable',reason:'insufficient_independent_cases',rows:[]};
 return compareReviewedEvidence({baseline,followup,userId,organizationId});
}
