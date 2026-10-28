export type FeedbackCursor={at:string;id:string};
export type AcademicReview={id:string;reviewedAt:string;source:'admin'|'manager';feedback:string|null;assistance:'recognition'|'guided'|'independent';criticalErrors:string[];rubricVersion:string};
export type AcademicFeedback={submissionId:string;attemptId:string;sourceRevision:number;reviews:AcademicReview[];nextCursor:string|null};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function timestamp(v:unknown):v is string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(v)||v.startsWith('0000'))return false;
 const d=new Date(v);return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,19)===v.slice(0,19);
}
/** Preserve PostgreSQL microseconds in the cursor; never round-trip through Date. */
export function feedbackCursor(value:unknown):FeedbackCursor|null{
 if(typeof value!=='string'||value.length>70)return null;
 const [at,id,...extra]=value.split('~');return !extra.length&&timestamp(at)&&uuid(id)?{at,id}:null;
}
export function validAcademicFeedback(value:unknown,attemptId:string):value is AcademicFeedback{
 if(!object(value)||!exact(value,['submissionId','attemptId','sourceRevision','reviews','nextCursor'])||!uuid(value.submissionId)||value.attemptId!==attemptId||!Number.isSafeInteger(value.sourceRevision)||Number(value.sourceRevision)<0||!Array.isArray(value.reviews)||value.reviews.length>10)return false;
 const ids=new Set<string>();
 for(const review of value.reviews){
  if(!object(review)||!exact(review,['id','reviewedAt','source','feedback','assistance','criticalErrors','rubricVersion'])||!uuid(review.id)||ids.has(review.id)||!timestamp(review.reviewedAt)||!['admin','manager'].includes(String(review.source))||(review.feedback!==null&&(typeof review.feedback!=='string'||[...review.feedback].length>6000))||!['recognition','guided','independent'].includes(String(review.assistance))||typeof review.rubricVersion!=='string'||!review.rubricVersion||review.rubricVersion.length>500||!Array.isArray(review.criticalErrors)||review.criticalErrors.length>4||!review.criticalErrors.every(e=>['data_exposure','unauthorized_change','invented_commitment','unverified_closure'].includes(String(e)))||new Set(review.criticalErrors).size!==review.criticalErrors.length)return false;
  ids.add(review.id);
 }
 if(value.nextCursor===null)return true;
 const cursor=feedbackCursor(value.nextCursor),last=value.reviews.at(-1);
 return value.reviews.length===10&&!!cursor&&cursor.at===last?.reviewedAt&&cursor.id===last?.id;
}
