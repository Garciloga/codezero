import 'server-only';
import {workspaceSandboxEnabled,workspaceProductionEnabled} from '../workspace-sandbox';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {attemptService} from './attempt-service';
import {supabaseAttemptRepository,supabaseAttemptLister} from './supabase-attempt-repository';
import {FIRST_CHAPTER} from './campaign';
import {comparisonPresentationService} from './comparison-presentation-service';
import {trainingPerson} from '../role-training-server';
import {accessibleChapters,runtimeChapter} from './chapter-runtime';
import {entitledAttemptPage} from './entitled-attempts';
import {readCampaignProgress} from './campaign-progress';
import {releasedEvidenceMapping} from './chapter-academics';
import {roleTrainingEnabled} from '../role-training-policy';
import {livePersonalAccess,personalChapterEntitled} from './personal-entitlement';
import {supabaseAcademicEvidence,supabaseAcademicEvidenceReader,supabaseAcademicFeedbackReader} from './supabase-academic-evidence';

/** Owner-approved release: production still requires its canonical project and explicit flag. */
export function detroidEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID==='1'&&(workspaceSandboxEnabled(env)||(env.CODEZERO_DETROID_PRODUCTION==='1'&&workspaceProductionEnabled(env)));
}
export function prismaExperienceEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID_EXPERIENCE==='1'&&detroidEnabled(env);
}
export async function personalDetroidSession(){
 if(!detroidEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const actor={id:session.user.id,active:true};
 // QA-only navigation preview: requires verified Auth app_metadata and exact QA ref.
 const isQaShowcase=(user:typeof session.user)=>workspaceSandboxEnabled()&&
  process.env.CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'&&
  user.app_metadata?.garciloga_demo==='prisma_cs_am_showcase_v1';
 const identity={id:actor.id,active:true,plan:session.profile.plan_name,role:session.profile.role,qaDemo:isQaShowcase(session.user)};
 if(!personalChapterEntitled(identity,FIRST_CHAPTER.id,FIRST_CHAPTER.version))return null;
 const resolveIdentity=async()=>{
  const current=await workspaceUser();
  return current?{id:current.user.id,active:true,plan:current.profile.plan_name,role:current.profile.role,qaDemo:isQaShowcase(current.user)}:null;
 };
 const access=livePersonalAccess(resolveIdentity);
 const list=supabaseAttemptLister(createAdminSupabase());
 const repository=supabaseAttemptRepository(createAdminSupabase(),actor.id);
 const scenario=async(id:string,version:number)=>personalChapterEntitled(identity,id,version)?runtimeChapter(id,version):null;
 const service=attemptService({
  listAttempts:async(current,before)=>{
   const profile=await resolveIdentity();
   if(!profile||profile.id!==current.id||!personalChapterEntitled(profile,FIRST_CHAPTER.id,FIRST_CHAPTER.version))throw Error('FORBIDDEN');
   const page=await entitledAttemptPage(list,current,before,(id,version)=>personalChapterEntitled(profile,id,version));
   const fresh=await resolveIdentity();
   if(!fresh||fresh.id!==current.id||fresh.plan!==profile.plan||fresh.role!==profile.role||fresh.qaDemo!==profile.qaDemo||!personalChapterEntitled(fresh,FIRST_CHAPTER.id,FIRST_CHAPTER.version))throw Error('FORBIDDEN');
   return page;
  },
  repository,access,
  scenario,
  evidenceMapping:async(id,version)=>releasedEvidenceMapping(id,version),
  submitEvidence:roleTrainingEnabled()?supabaseAcademicEvidence(createAdminSupabase()):undefined,
  readFeedback:roleTrainingEnabled()?supabaseAcademicFeedbackReader(createAdminSupabase()):undefined,
  readEvidence:roleTrainingEnabled()?supabaseAcademicEvidenceReader(createAdminSupabase()):undefined,
  // Approved post-attempt exploration for the initial case; completion is enforced by service.
  allowExploration:async(_actor,attempt)=>personalChapterEntitled(identity,attempt.scenarioId,attempt.scenarioVersion),
 });
 const comparison=comparisonPresentationService({repository,access,scenario,
  allowSavedComparison:async(_actor,attempt)=>prismaExperienceEnabled()&&personalChapterEntitled(identity,attempt.scenarioId,attempt.scenarioVersion)});
 const revalidate=async()=>{const current=await resolveIdentity();return !!current&&current.id===actor.id&&current.plan===identity.plan&&current.role===identity.role&&current.qaDemo===identity.qaDemo&&personalChapterEntitled(current,FIRST_CHAPTER.id,FIRST_CHAPTER.version);};
 const campaign=()=>readCampaignProgress({actor,service,plan:identity.plan,role:identity.role,qaDemoUnlocked:identity.qaDemo,revalidate});
 const startChapter=async(input:{id:string;company:string;chapter:number})=>{
  const chapter=accessibleChapters(identity.plan,identity.role).find(c=>c.chapter===input.chapter);
  if(!chapter)throw Error('NOT_FOUND');
  if(chapter.chapter>1&&!(await campaign()).chapters.find(c=>c.chapter===chapter.chapter)?.unlocked)throw Error('CHAPTER_LOCKED');
  return service.start(actor,{id:input.id,company:input.company,organizationId:null,scenarioId:chapter.scenarioId,scenarioVersion:chapter.version});
 };
 return {actor,service,comparison,plan:identity.plan,role:identity.role,campaign,startChapter,
  readCompetencies:async()=>roleTrainingEnabled()?(await trainingPerson(actor.id,null))?.competencyView??null:null,
  revalidate,
 };
}
