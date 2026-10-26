import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Actor,Attempt} from './attempt-service';
import {decodeAcademicEvidence,DETROID_CASE_ACTIVITY,type AcademicEvidenceInput,type AcademicEvidenceReceipt} from './academic-evidence.ts';

/** Private RPC, after server replay. SQL locks and rechecks live profile,
 * ownership, revision and catalog; delegates submission/review to Academia. */
export function supabaseAcademicEvidence(client:Pick<SupabaseClient,'rpc'>){
  return async(actor:Actor,attempt:Attempt,input:AcademicEvidenceInput):Promise<AcademicEvidenceReceipt>=>{
    if(!actor.active||attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
    if(!decodeAcademicEvidence(input))throw Error('INVALID_EVIDENCE_SUBMISSION');
    const {data,error}=await client.rpc('submit_detroid_case_evidence',{
      p_actor:actor.id,p_attempt:attempt.id,p_expected:attempt.revision,
      p_request:input.requestId,p_draft:input.draft,p_assistance:input.assistance,
    });
    if(error){
      if(error.code==='42501')throw Error('FORBIDDEN');
      const code=['REVISION_CONFLICT','DETROID_ALREADY_SUBMITTED','REQUEST_CONFLICT','ATTEMPT_NOT_FINISHED','DETROID_ACTIVITY_UNAVAILABLE']
        .find(code=>error.message?.includes(code));
      throw Error(code??'ACADEMIC_SUBMISSION_UNAVAILABLE');
    }
    if(!data||data.submissionId!==input.requestId||data.attemptId!==attempt.id||data.sourceRevision!==attempt.revision
      ||data.activityKey!==DETROID_CASE_ACTIVITY.key||!['pending_human_review','reviewed'].includes(data.reviewState)
      ||typeof data.submittedAt!=='string'||!Number.isFinite(Date.parse(data.submittedAt)))throw Error('INVALID_ACADEMIC_RECEIPT');
    return data as AcademicEvidenceReceipt;
  };
}
