import 'server-only';
import {workspaceSandboxEnabled} from '../workspace-sandbox';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {attemptService} from './attempt-service';
import {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister} from './supabase-attempt-repository';
import {FIRST_CHAPTER} from './campaign';
import {FIRST_CHAPTER_EVIDENCE_MAPPING} from './evidence-mapping';
import {roleTrainingEnabled} from '../role-training-policy';
import {detroidSessionIdentity,sessionBoundDetroidClient} from './session-client';
import {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader} from './supabase-academic-evidence';

/** Initial API is sandbox-only until corporate policy and release are reconciled. */
export function detroidEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID==='1'&&workspaceSandboxEnabled(env);
}
export async function personalDetroidSession(){
 if(!detroidEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const {data:verified,error}=await session.supabase.auth.getClaims();
 if(error||!verified)return null;
 const identity=detroidSessionIdentity(session.user.id,verified.claims);
 const client=sessionBoundDetroidClient(createAdminSupabase(),identity);
 const actor={id:session.user.id,active:true};
 const service=attemptService({
  listAttempts:supabaseAttemptLister(client),
  repository:supabaseAttemptRepository(client,actor.id),access:personalAttemptAccess,
  scenario:async(id,version)=>id===FIRST_CHAPTER.id&&version===FIRST_CHAPTER.version?structuredClone(FIRST_CHAPTER):null,
  evidenceMapping:async(id,version)=>id===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioId&&version===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioVersion?structuredClone(FIRST_CHAPTER_EVIDENCE_MAPPING):null,
  submitEvidence:roleTrainingEnabled()?supabaseAcademicEvidence(client):undefined,
  readFeedback:roleTrainingEnabled()?supabaseAcademicFeedbackReader(client):undefined,
  readEvidence:roleTrainingEnabled()?supabaseAcademicEvidenceReader(client):undefined,
  // Approved post-attempt exploration for the initial case; completion is enforced by service.
  allowExploration:async(_actor,attempt)=>attempt.scenarioId===FIRST_CHAPTER.id&&attempt.scenarioVersion===FIRST_CHAPTER.version,
 });
 return {actor,service};
}
