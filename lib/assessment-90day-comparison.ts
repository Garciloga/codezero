import {COMPETENCIES, type CompetencyEvidence, type CompetencyKey} from "./competency-matrix.ts";

/**
 * Optional, descriptive comparison of two sets of HUMAN-reviewed learning
 * evidence. The present pilot does not fetch or persist such evidence.
 * Never infer employment aptitude, diagnose people or attribute causal impact.
 */
export const COMPARISON_VERSION = "reviewed-learning-delta-v1";
export type LearningComparisonRow = {
  key:CompetencyKey; baseline:number; followup:number; delta:number;
  baselineEvidence:number; followupEvidence:number;
};
export type LearningComparison =
 | {status:"available";version:typeof COMPARISON_VERSION;minDays:90;
    rows:LearningComparisonRow[]; basedOn:"reviewed_simulated_learning_evidence"}
 | {status:"unavailable";reason:"missing_review"|"insufficient_independent_cases"|"waiting_90_days";rows:[]};
export type ComparisonInput={
 baseline:CompetencyEvidence[]; followup:CompetencyEvidence[];
 userId:string;organizationId:string|null;
};
const maxRecords=400;
const validDate=(s:string)=>Number.isFinite(Date.parse(s)) && /^(19|20)\d\d-/.test(s);
const human=(e:CompetencyEvidence)=>e.review_source==="manager"||e.review_source==="admin";
const eligible=(e:CompetencyEvidence)=>human(e)&&!e.critical_errors.length&&
 e.assistance==="independent"&&validDate(e.observed_at)&&
 e.kind!=="exercise"&&e.competency_scores&&typeof e.competency_scores==="object";
function rounded(n:number){return Math.round(n*100)/100;}
export function compareReviewedEvidence(input:ComparisonInput):LearningComparison{
 const {baseline,followup,userId,organizationId}=input;
 if(!Array.isArray(baseline)||!Array.isArray(followup)||
    baseline.length>maxRecords||followup.length>maxRecords||
    !userId||typeof userId!=="string"||!(organizationId===null||typeof organizationId==="string"))
   throw Error("INVALID_COMPARISON_INPUT");
 const all=[...baseline,...followup];
 if(all.some(e=>!e||e.user_id!==userId||e.organization_id!==organizationId))
   throw Error("CROSS_SCOPE_EVIDENCE");
 const before=baseline.filter(eligible),after=followup.filter(eligible);
 if(!before.length||!after.length)return {status:"unavailable",reason:"missing_review",rows:[]};
 const bKeys=new Set(before.map(e=>e.independent_key)),aKeys=new Set(after.map(e=>e.independent_key));
 if([...bKeys].some(k=>!k||aKeys.has(k)))throw Error("REUSED_EVIDENCE");
 const beforeLast=Math.max(...before.map(e=>Date.parse(e.observed_at)));
 const afterFirst=Math.min(...after.map(e=>Date.parse(e.observed_at)));
 if(!Number.isFinite(beforeLast)||!Number.isFinite(afterFirst)||
    afterFirst-beforeLast < 90*86400000)
   return {status:"unavailable",reason:"waiting_90_days",rows:[]};
 const metrics=Object.keys(COMPETENCIES) as CompetencyKey[];
 const rows:LearningComparisonRow[]=[];
 for(const key of metrics){
  const collect=(items:CompetencyEvidence[])=>{
   const unique=new Map<string,number>();
   for(const e of items){
    const v=e.competency_scores[key];
    if(Number.isInteger(v)&&Number(v)>=0&&Number(v)<=4){
     if(unique.has(e.independent_key))continue;
     unique.set(e.independent_key,Number(v));
    }
   }
   return [...unique.values()];
  };
  const a=collect(before),b=collect(after);
  if(a.length<2||b.length<2)continue;
  const avg=(values:number[])=>rounded(values.reduce((s,x)=>s+x,0)/values.length);
  const baselineScore=avg(a),followupScore=avg(b);
  rows.push({key,baseline:baselineScore,followup:followupScore,
   delta:rounded(followupScore-baselineScore),baselineEvidence:a.length,followupEvidence:b.length});
 }
 if(!rows.length)
  return {status:"unavailable",reason:"insufficient_independent_cases",rows:[]};
 return {status:"available",version:COMPARISON_VERSION,minDays:90,
  rows,basedOn:"reviewed_simulated_learning_evidence"};
}
