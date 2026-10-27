import 'server-only';
import {workspaceSandboxEnabled} from '../workspace-sandbox';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {attemptService} from './attempt-service';
import {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister,supabaseComparisonPair} from './supabase-attempt-repository';
import {privateComparison} from './private-comparison';
import {compareSavedAttempts} from './saved-comparison';
import {FIRST_CHAPTER} from './campaign';
import {FIRST_CHAPTER_EVIDENCE_MAPPING} from './evidence-mapping';
import {roleTrainingEnabled} from '../role-training-policy';
import {detroidSessionIdentity,sessionBoundDetroidClient} from './session-client';
import {supabaseDetroidHumanReview} from './human-review';
import {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader,supabaseAcademicLifecycleReader} from './supabase-academic-evidence';

/** Initial API is sandbox-only until corporate policy and release are reconciled. */
export function detroidEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID==='1'&&workspaceSandboxEnabled(env);
}
/** Existing academic review UI; personal Detroid reviewers are live admins only. */
export async function detroidReviewerSession(){
 if(!detroidEnabled()||!roleTrainingEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 if(!['owner','admin'].includes(session.profile.role))throw Error('FORBIDDEN');
 const {data:verified,error}=await session.supabase.auth.getClaims();if(error||!verified)return null;
 const identity=detroidSessionIdentity(session.user.id,verified.claims);
 const client=sessionBoundDetroidClient(createAdminSupabase(),identity);
 return {actor:{id:session.user.id,active:true},review:supabaseDetroidHumanReview(client,session.user.id)};
}
export async function personalDetroidSession(){
 if(!detroidEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const {data:verified,error}=await session.supabase.auth.getClaims();
 if(error||!verified)return null;
 const identity=detroidSessionIdentity(session.user.id,verified.claims);
 const client=sessionBoundDetroidClient(createAdminSupabase(),identity);
 const actor={id:session.user.id,active:true};
 const scenario=async(id:string,version:number)=>id===FIRST_CHAPTER.id&&version===FIRST_CHAPTER.version?structuredClone(FIRST_CHAPTER):null;
 const service=attemptService({
  listAttempts:supabaseAttemptLister(client),
  repository:supabaseAttemptRepository(client,actor.id),access:personalAttemptAccess,
  scenario,
  compareAttempts:(actor,input)=>privateComparison({readPair:supabaseComparisonPair(client),scenario,
   compare:compareSavedAttempts,
   allowed:async(_actor,left,right)=>[left,right].every(attempt=>attempt.scenarioId===FIRST_CHAPTER.id&&attempt.scenarioVersion===FIRST_CHAPTER.version),
  },actor,input),
  evidenceMapping:async(id,version)=>id===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioId&&version===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioVersion?structuredClone(FIRST_CHAPTER_EVIDENCE_MAPPING):null,
  submitEvidence:roleTrainingEnabled()?supabaseAcademicEvidence(client):undefined,
  readFeedback:roleTrainingEnabled()?supabaseAcademicFeedbackReader(client):undefined,
  readEvidence:roleTrainingEnabled()?supabaseAcademicEvidenceReader(client):undefined,
  readLifecycle:roleTrainingEnabled()?supabaseAcademicLifecycleReader(client):undefined,
  // Approved post-attempt exploration for the initial case; completion is enforced by service.
  allowExploration:async(_actor,attempt)=>attempt.scenarioId===FIRST_CHAPTER.id&&attempt.scenarioVersion===FIRST_CHAPTER.version,
 });
 return {actor,service};
}
