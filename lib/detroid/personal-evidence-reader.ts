import 'server-only';
import {personalDetroidSession} from './server';
import type {Actor,attemptService} from './attempt-service';
import type {AcademicEvidenceReceipt} from './academic-evidence';
import type {proposeDecisionEvidence} from './evidence-candidates';

type EvidenceService=Pick<ReturnType<typeof attemptService>,'attempts'|'evidenceCandidates'|'submission'>;
export type PersonalEvidencePage={
 contractVersion:1;context:{kind:'personal';organizationId:null};
 entries:{proposal:ReturnType<typeof proposeDecisionEvidence>;receipt:AcademicEvidenceReceipt|null}[];
 nextCursor:string|null;grantsValidatedCompetency:false;grantsCertificate:false;
};
/** Bounded page over the existing private index; every source reauthorizes and
 * checks its selected revision. Never silently convert failed reads into no data.
 * The page is not a transaction-wide snapshot of all attempts/academic reviews. */
export async function readPersonalEvidencePage(service:EvidenceService,actor:Actor,before:string|null=null):Promise<PersonalEvidencePage>{
 if(!actor.active||!actor.id)throw Error('FORBIDDEN');
 const page=await service.attempts(actor,before);
 const entries:PersonalEvidencePage['entries']=[];
 for(const item of page.attempts){
  if(!item.available)continue;
  let proposal:ReturnType<typeof proposeDecisionEvidence>;
  try{proposal=await service.evidenceCandidates(actor,item.id,item.revision);}
  catch(error){if(error instanceof Error&&error.message==='ATTEMPT_NOT_FINISHED')continue;throw error;}
  const status=await service.submission(actor,item.id);
  if(status.revision!==item.revision)throw Error('REVISION_CONFLICT');
  // Human-reviewed cases belong to the canonical history, not a pending-practice
  // projection. Repetition does not create an independent competency record.
  if(status.receipt?.reviewState!=='reviewed')entries.push({proposal,receipt:status.receipt});
 }
 // Check again before returning an accumulated page, including an all-skipped
 // page. This is authorization, not a claim of snapshot consistency.
 await service.attempts(actor,before);
 return {contractVersion:1,context:{kind:'personal',organizationId:null},entries,nextCursor:page.nextCursor,grantsValidatedCompetency:false,grantsCertificate:false};
}
/** F4 entrypoint resolves only the current session; no target-user/tenant input. */
export async function personalDetroidEvidencePage(before:string|null=null){
 const session=await personalDetroidSession();
 if(!session)return null;
 return readPersonalEvidencePage(session.service,session.actor,before);
}
