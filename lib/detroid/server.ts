import 'server-only';
import {workspaceSandboxEnabled} from '../workspace-sandbox';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {attemptService} from './attempt-service';
import {supabaseAttemptRepository,supabaseAttemptLister} from './supabase-attempt-repository';
import {FIRST_CHAPTER} from './campaign';
import {comparisonPresentationService} from './comparison-presentation-service';
import {trainingPerson} from '../role-training-server';
import {FIRST_CHAPTER_EVIDENCE_MAPPING} from './evidence-mapping';
import {roleTrainingEnabled} from '../role-training-policy';
import {livePersonalAccess,personalChapterEntitled} from './personal-entitlement';
import {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader} from './supabase-academic-evidence';

/** Initial API is sandbox-only until corporate policy and release are reconciled. */
export function detroidEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID==='1'&&workspaceSandboxEnabled(env);
}
export function prismaExperienceEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID_EXPERIENCE==='1'&&detroidEnabled(env);
}
export async function personalDetroidSession(){
 if(!detroidEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const actor={id:session.user.id,active:true};
 const identity={id:actor.id,active:true,plan:session.profile.plan_name,role:session.profile.role};
 if(!personalChapterEntitled(identity,FIRST_CHAPTER.id,FIRST_CHAPTER.version))return null;
 const resolveIdentity=async()=>{
  const current=await workspaceUser();
  return current?{id:current.user.id,active:true,plan:current.profile.plan_name,role:current.profile.role}:null;
 };
 const access=livePersonalAccess(resolveIdentity);
 const list=supabaseAttemptLister(createAdminSupabase());
 const repository=supabaseAttemptRepository(createAdminSupabase(),actor.id);
 const scenario=async(id:string,version:number)=>id===FIRST_CHAPTER.id&&version===FIRST_CHAPTER.version?structuredClone(FIRST_CHAPTER):null;
 const service=attemptService({
  listAttempts:async(current,before)=>{
   const profile=await resolveIdentity();
   if(!profile||profile.id!==current.id||!personalChapterEntitled(profile,FIRST_CHAPTER.id,FIRST_CHAPTER.version))throw Error('FORBIDDEN');
   const page=await list(current,before);
   // Do not serialize metadata for unavailable/restricted chapters. Preserve the
   // cursor contract; an inconsistent store fails closed instead of leaking rows.
   if(page.attempts.some(item=>!personalChapterEntitled(profile,item.scenarioId,item.scenarioVersion)))throw Error('NOT_FOUND');
   const fresh=await resolveIdentity();
   if(!fresh||fresh.id!==current.id||!personalChapterEntitled(fresh,FIRST_CHAPTER.id,FIRST_CHAPTER.version))throw Error('FORBIDDEN');
   return page;
  },
  repository,access,
  scenario,
  evidenceMapping:async(id,version)=>id===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioId&&version===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioVersion?structuredClone(FIRST_CHAPTER_EVIDENCE_MAPPING):null,
  submitEvidence:roleTrainingEnabled()?supabaseAcademicEvidence(createAdminSupabase()):undefined,
  readFeedback:roleTrainingEnabled()?supabaseAcademicFeedbackReader(createAdminSupabase()):undefined,
  readEvidence:roleTrainingEnabled()?supabaseAcademicEvidenceReader(createAdminSupabase()):undefined,
  // Approved post-attempt exploration for the initial case; completion is enforced by service.
  allowExploration:async(_actor,attempt)=>attempt.scenarioId===FIRST_CHAPTER.id&&attempt.scenarioVersion===FIRST_CHAPTER.version,
 });
 const comparison=comparisonPresentationService({repository,access,scenario,
  allowSavedComparison:async(_actor,attempt)=>prismaExperienceEnabled()&&attempt.scenarioId===FIRST_CHAPTER.id&&attempt.scenarioVersion===FIRST_CHAPTER.version});
 return {actor,service,comparison,plan:identity.plan,
  readCompetencies:async()=>roleTrainingEnabled()?(await trainingPerson(actor.id,null))?.competencyView??null:null,
  revalidate:async()=>{const current=await resolveIdentity();return !!current&&current.id===actor.id&&personalChapterEntitled(current,FIRST_CHAPTER.id,FIRST_CHAPTER.version);},
 };
}
