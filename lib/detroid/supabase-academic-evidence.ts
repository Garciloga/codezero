import 'server-only';
import {DETROID_ACADEMIC_ACTIVITY_KEY} from './academic-receipt.ts';
import {chapterRubric,releasedEvidenceMapping} from './chapter-academics';
import {feedbackCursor,validAcademicFeedback,type AcademicFeedback} from './academic-feedback.ts';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Actor,Attempt} from './attempt-service';
import {decodeAcademicEvidence,type AcademicEvidenceInput,type AcademicEvidenceReceipt} from './academic-evidence.ts';
import {validAcademicReceipt} from './academic-receipt.ts';

/** Private RPC, after server replay. SQL locks and rechecks live profile,
 * ownership, revision and catalog; delegates submission/review to Academia. */
export function supabaseAcademicEvidence(client:Pick<SupabaseClient,'rpc'>){
  return async(actor:Actor,attempt:Attempt,input:AcademicEvidenceInput):Promise<AcademicEvidenceReceipt>=>{
    if(!actor.active||attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
    if(!decodeAcademicEvidence(input))throw Error('INVALID_EVIDENCE_SUBMISSION');
    if(!releasedEvidenceMapping(attempt.scenarioId,attempt.scenarioVersion))throw Error('DETROID_ACTIVITY_UNAVAILABLE');
    const rubric=chapterRubric(attempt.scenarioId,attempt.scenarioVersion);
    if(rubric&&rubric.reviewStatus!=='approved')throw Error('DETROID_ACTIVITY_UNAVAILABLE');
    const {data,error}=await client.rpc(rubric?'submit_detroid_chapter_evidence':'submit_detroid_case_evidence',{
      p_actor:actor.id,p_attempt:attempt.id,p_expected:attempt.revision,
      p_request:input.requestId,p_draft:input.draft,p_assistance:input.assistance,...(rubric?{p_binding_hash:rubric.bindingHash}:{}),
    });
    if(error){
      if(error.code==='42501')throw Error('FORBIDDEN');
      const code=['REVISION_CONFLICT','DETROID_ALREADY_SUBMITTED','REQUEST_CONFLICT','ATTEMPT_NOT_FINISHED','DETROID_ACTIVITY_UNAVAILABLE']
        .find(code=>error.message?.includes(code));
      throw Error(code??'ACADEMIC_SUBMISSION_UNAVAILABLE');
    }
    if(!validAcademicReceipt(data,attempt.id)||data.submissionId!==input.requestId||data.sourceRevision!==attempt.revision||data.activityKey!==(rubric?.activityKey??DETROID_ACADEMIC_ACTIVITY_KEY))throw Error('INVALID_ACADEMIC_RECEIPT');
    return data as AcademicEvidenceReceipt;
  };
}
export function supabaseAcademicEvidenceReader(client:Pick<SupabaseClient,'rpc'>){
 return async(actor:Actor,attempt:Attempt):Promise<AcademicEvidenceReceipt|null>=>{
  if(!actor.active||attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
  const {data,error}=await client.rpc('read_detroid_case_evidence',{p_actor:actor.id,p_attempt:attempt.id});
  if(error)throw Error(error.code==='42501'?'FORBIDDEN':'ACADEMIC_SUBMISSION_UNAVAILABLE');
  if(data===null)return null;
  if(!validAcademicReceipt(data,attempt.id)||data.sourceRevision>attempt.revision||data.activityKey!==(chapterRubric(attempt.scenarioId,attempt.scenarioVersion)?.activityKey??DETROID_ACADEMIC_ACTIVITY_KEY))throw Error('INVALID_ACADEMIC_RECEIPT');
  return data;
 };
}

export function supabaseAcademicFeedbackReader(client:Pick<SupabaseClient,'rpc'>){
 return async(actor:Actor,attempt:Attempt,before:string|null):Promise<AcademicFeedback|null>=>{
  if(!actor.active||attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
  const cursor=before===null?null:feedbackCursor(before);
  if(before!==null&&!cursor)throw Error('INVALID_FEEDBACK_CURSOR');
  const {data,error}=await client.rpc('read_detroid_case_feedback',{p_actor:actor.id,p_attempt:attempt.id,p_before_at:cursor?.at??null,p_before_id:cursor?.id??null});
  if(error)throw Error(error.code==='42501'?'FORBIDDEN':'ACADEMIC_SUBMISSION_UNAVAILABLE');
  if(data===null)return null;
  if(!validAcademicFeedback(data,attempt.id)||data.sourceRevision>attempt.revision||data.nextCursor!==null&&data.nextCursor===before)throw Error('INVALID_ACADEMIC_FEEDBACK');
  return data;
 };
}
