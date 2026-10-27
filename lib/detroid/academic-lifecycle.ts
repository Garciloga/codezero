/** Transport facts, not a competency evaluation. null/unknown must stay unknown. */
export type AcademicLifecycle={
 attemptId:string;revision:number;submissionId:string|null;sourceRevision:number|null;
 delivery:'not_submitted'|'submitted';review:'not_requested'|'pending'|'completed';
 correction:'none'|'recorded'|'unknown';validation:'canonical_read_required';
 latestReview:{id:string;reviewedAt:string;reevaluationOf:string|null;rubricVersion:string;supersedesReviewId?:string|null}|null;
};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key));
export function validAcademicLifecycle(value:unknown,id:string):value is AcademicLifecycle{
 if(!object(value)||!exact(value,['attemptId','revision','submissionId','sourceRevision','delivery','review','correction','validation','latestReview'])
  ||value.attemptId!==id||!Number.isSafeInteger(value.revision)||Number(value.revision)<0||value.validation!=='canonical_read_required')return false;
 if(value.submissionId===null)return value.sourceRevision===null&&value.delivery==='not_submitted'&&value.review==='not_requested'&&value.correction==='none'&&value.latestReview===null;
 if(!uuid(value.submissionId)||!Number.isSafeInteger(value.sourceRevision)||Number(value.sourceRevision)<0||Number(value.sourceRevision)>Number(value.revision)||value.delivery!=='submitted')return false;
 if(value.review==='pending')return value.latestReview===null&&value.correction==='none';
 const latest=value.latestReview;
 return value.review==='completed'&&['none','recorded','unknown'].includes(String(value.correction))&&object(latest)
  &&exact(latest,['id','reviewedAt','reevaluationOf','rubricVersion',...(Object.hasOwn(latest,'supersedesReviewId')?['supersedesReviewId']:[])])&&uuid(latest.id)
  &&(!Object.hasOwn(latest,'supersedesReviewId')||latest.supersedesReviewId===null||uuid(latest.supersedesReviewId))
  &&typeof latest.reviewedAt==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(latest.reviewedAt)&&Number.isFinite(Date.parse(latest.reviewedAt))
  &&(latest.reevaluationOf===null||uuid(latest.reevaluationOf))&&typeof latest.rubricVersion==='string'&&latest.rubricVersion.length>0&&latest.rubricVersion.length<=500;
}
