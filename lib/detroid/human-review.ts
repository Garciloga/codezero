import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
export type DetroidHumanReview={requestId:string;submissionId:string;expected:string|null;scores:{diagnosis:number;planning:number;communication:number};feedback:string;errors:string[];assistance:'guided'|'independent'};
export type DetroidReviewReceipt={requestId:string;submissionId:string;reviewId:string;supersedesReviewId:string|null};
/** Legacy direct forms have no request key. A live actor + submission + expected
 * head identify one CAS transition; keep its key stable across lost responses. */
export function legacyDetroidReviewRequestId(actor:string,submission:string,expected:string|null){
 const hex=createHash('sha256').update(JSON.stringify(['detroid-review-v1',actor,submission,expected])).digest('hex').slice(0,32);
 return `${hex.slice(0,8)}-${hex.slice(8,12)}-8${hex.slice(13,16)}-8${hex.slice(17,20)}-${hex.slice(20)}`;
}
export function decodeDetroidReviewForm(form:FormData):DetroidHumanReview|null{
 const keys=['request_id','submission_id','expected','score_diagnosis','score_planning','score_communication','feedback','errors','assistance'];
 if([...form.keys()].some(key=>!keys.includes(key))||keys.filter(key=>key!=='errors').some(key=>form.getAll(key).length!==1))return null;
 const requestId=form.get('request_id'),submissionId=form.get('submission_id'),expected=form.get('expected')||null,feedback=form.get('feedback'),assistance=form.get('assistance');
 const errors=form.getAll('errors');
 if(!uuid(requestId)||!uuid(submissionId)||(expected!==null&&!uuid(expected))||typeof feedback!=='string'||[...feedback.trim()].length<40||[...feedback].length>6000
  ||!['guided','independent'].includes(String(assistance))||errors.length>4||new Set(errors).size!==errors.length||!errors.every(e=>typeof e==='string'&&['data_exposure','unauthorized_change','invented_commitment','unverified_closure'].includes(e)))return null;
 const score=(key:string)=>{const value=form.get('score_'+key);return typeof value==='string'&&/^[0-4]$/.test(value)?Number(value):null;};
 const diagnosis=score('diagnosis'),planning=score('planning'),communication=score('communication');
 if(diagnosis===null||planning===null||communication===null)return null;
 return {requestId,submissionId,expected:expected as string|null,scores:{diagnosis,planning,communication},feedback,errors:errors as string[],assistance:assistance as DetroidHumanReview['assistance']};
}
export function supabaseDetroidHumanReview(client:Pick<SupabaseClient,'rpc'>,actorId:string){
 return async(input:DetroidHumanReview):Promise<DetroidReviewReceipt>=>{
  const {data,error}=await client.rpc('review_detroid_case_evidence',{p_actor:actorId,p_request:input.requestId,p_submission:input.submissionId,p_expected:input.expected,p_scores:input.scores,p_feedback:input.feedback,p_errors:input.errors,p_assistance:input.assistance});
  if(error){
   if(error.code==='42501')throw Error('FORBIDDEN');
   throw Error(['NOT_FOUND','REVIEW_CONFLICT','REQUEST_CONFLICT','INVALID_REVIEW','FLOW_REVIEW_REQUIRED'].find(code=>error.message?.includes(code))??'REVIEW_UNAVAILABLE');
  }
  if(!data||Object.keys(data).sort().join(',')!=='requestId,reviewId,submissionId,supersedesReviewId'||data.requestId!==input.requestId||data.submissionId!==input.submissionId||!uuid(data.reviewId)||data.supersedesReviewId!==input.expected)throw Error('INVALID_REVIEW_RECEIPT');
  return data;
 };
}
