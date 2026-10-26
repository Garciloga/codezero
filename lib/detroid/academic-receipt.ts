import type {AcademicEvidenceReceipt} from './academic-evidence';
export const DETROID_ACADEMIC_ACTIVITY_KEY='detroid-cs-am-renewal-adoption';
/** No rubric or scenario narrative crosses the client boundary with this helper. */
export function validAcademicReceipt(value:unknown,attemptId:string):value is AcademicEvidenceReceipt{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const v=value as Record<string,unknown>;
 return typeof v.submissionId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v.submissionId)
  &&v.attemptId===attemptId&&Number.isSafeInteger(v.sourceRevision)&&Number(v.sourceRevision)>=0
  &&v.activityKey===DETROID_ACADEMIC_ACTIVITY_KEY&&['pending_human_review','reviewed'].includes(String(v.reviewState))
  &&typeof v.submittedAt==='string'&&Number.isFinite(Date.parse(v.submittedAt));
}
