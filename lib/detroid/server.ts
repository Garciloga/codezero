import 'server-only';
import {workspaceSandboxEnabled} from '../workspace-sandbox';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {attemptService} from './attempt-service';
import {supabaseAttemptRepository,personalAttemptAccess} from './supabase-attempt-repository';
import {FIRST_CHAPTER,playableCase} from './campaign';
import {draftForReview,evidenceCandidate,reviewStatus,type ReviewStatus} from './evidence';
import {randomUUID} from 'node:crypto';

/** Initial API is sandbox-only until corporate policy and release are reconciled. */
export function detroidEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID==='1'&&workspaceSandboxEnabled(env);
}
export async function personalDetroidSession(){
 if(!detroidEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const actor={id:session.user.id,active:true};
 const admin=createAdminSupabase(),repository=supabaseAttemptRepository(admin,actor.id);
 const service=attemptService({
  repository,access:personalAttemptAccess,
  scenario:async(id,version)=>{const s=playableCase(id,version);return s?structuredClone(s):null;},
  // Approved post-attempt exploration for the initial case; completion is enforced by service.
  allowExploration:async(_actor,attempt)=>attempt.scenarioId===FIRST_CHAPTER.id&&attempt.scenarioVersion===FIRST_CHAPTER.version,
 });
 /** B2 (a): send a finished attempt to the existing practice review queue. Authorization runs through
  * the service first; the candidate is rebuilt here from the stored commands, never from the client. */
 async function requestReview(id:string,revision:number,closing:string){
  await service.resume(actor,id);
  const attempt=await repository.read(id);if(!attempt)throw Error('NOT_FOUND');
  if(attempt.revision!==revision)throw Error('REVISION_CONFLICT');
  const scenario=playableCase(attempt.scenarioId,attempt.scenarioVersion);if(!scenario)throw Error('SCENARIO_UNAVAILABLE');
  const candidate=evidenceCandidate(scenario,attempt,new Date().toISOString());
  const {error}=await admin.rpc('submit_detroid_review',{p_actor:actor.id,p_request:randomUUID(),p_candidate:candidate,p_draft:draftForReview(scenario,candidate,closing)});
  if(error)throw Error(error.code==='42501'?'FORBIDDEN':error.message==='STALE_CANDIDATE'?'REVISION_CONFLICT':'REVIEW_UNAVAILABLE');
  return {state:'pending_human_review' as const};
 }
 /** Same candidate key as submit_detroid_review: one key per attempt revision. Own rows only. */
 async function reviewState(id:string,revision:number):Promise<ReviewStatus>{
  try{
   const key=`detroid:${id}:r${revision}`;
   const sub=await admin.from('learning_practice_submissions').select('id').eq('user_id',actor.id).eq('answers->0->>detroid_candidate',key).maybeSingle();
   if(sub.error)return reviewStatus(undefined,undefined);
   if(!sub.data)return reviewStatus(null,0);
   const done=await admin.from('learning_evidence_history').select('id',{count:'exact',head:true}).eq('submission_id',sub.data.id).in('review_source',['manager','admin']);
   return reviewStatus(sub.data,done.error?null:done.count??0);
  }catch{return 'unknown';}
 }
 /** Journey projection plus the server-side review state for finished attempts. */
 async function journeyWithReview(id:string){
  const path=await service.journey(actor,id);
  return {...path,review:path.finished?await reviewState(path.id,path.revision):'not_requested' as ReviewStatus};
 }
 return {actor,service,requestReview,journeyWithReview};
}
