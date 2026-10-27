import 'server-only';
import {workspaceSandboxEnabled} from '../workspace-sandbox';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {attemptService} from './attempt-service';
import {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister} from './supabase-attempt-repository';
import {FIRST_CHAPTER} from './campaign';
import {FIRST_CHAPTER_EVIDENCE_MAPPING} from './evidence-mapping';
import {roleTrainingEnabled} from '../role-training-policy';
import {readOwnPassportExperiences} from './passport-experiences';
import {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader} from './supabase-academic-evidence';

/** Initial API is sandbox-only until corporate policy and release are reconciled. */
export function detroidEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID==='1'&&workspaceSandboxEnabled(env);
}
/** Trusted, versioned policies shared by the attempt service and passport reads. */
const trustedScenario=async(id:string,version:number)=>id===FIRST_CHAPTER.id&&version===FIRST_CHAPTER.version?structuredClone(FIRST_CHAPTER):null;
const trustedMapping=async(id:string,version:number)=>id===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioId&&version===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioVersion?structuredClone(FIRST_CHAPTER_EVIDENCE_MAPPING):null;
export async function personalDetroidSession(){
 if(!detroidEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const actor={id:session.user.id,active:true};
 const service=attemptService({
  listAttempts:supabaseAttemptLister(createAdminSupabase()),
  repository:supabaseAttemptRepository(createAdminSupabase(),actor.id),access:personalAttemptAccess,
  scenario:trustedScenario,evidenceMapping:trustedMapping,
  submitEvidence:roleTrainingEnabled()?supabaseAcademicEvidence(createAdminSupabase()):undefined,
  readFeedback:roleTrainingEnabled()?supabaseAcademicFeedbackReader(createAdminSupabase()):undefined,
  readEvidence:roleTrainingEnabled()?supabaseAcademicEvidenceReader(createAdminSupabase()):undefined,
  // Approved post-attempt exploration for the initial case; completion is enforced by service.
  allowExploration:async(_actor,attempt)=>attempt.scenarioId===FIRST_CHAPTER.id&&attempt.scenarioVersion===FIRST_CHAPTER.version,
 });
 return {actor,service};
}

/** C2 · Own passport experiences (personal context only; read-only, no commands exposed). */
export async function ownDetroidExperiences(organizationId:string|null){
 if(!detroidEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const actor={id:session.user.id,active:true};
 return readOwnPassportExperiences(actor,organizationId,{repository:supabaseAttemptRepository(createAdminSupabase(),actor.id),
  listAttempts:supabaseAttemptLister(createAdminSupabase()),scenario:trustedScenario,evidenceMapping:trustedMapping});
}
