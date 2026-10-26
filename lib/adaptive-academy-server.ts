import 'server-only';
import {createServerSupabase} from './supabase-server';
import {listPublishedCourses} from './published-courses-server';
import {detroidEnabled} from './detroid/server';
import {competencyProfile,type CompetencyEvidence,type JobProfile} from './competency-matrix';
import {activeFeedback,assembleSources,hiddenView,recommend,type FeedbackRow,type Recommendation} from './adaptive-academy';

/** B3 stays OFF unless explicitly enabled; enabling it in production needs a separate release decision. */
export const adaptiveAcademyEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_ADAPTIVE_ACADEMY==='1';
export type HomeRecommendations={status:'ready';items:Recommendation[];organizationId:string|null;feedback:boolean;hidden:ReturnType<typeof hiddenView>}|{status:'unavailable'};

/** Learner's own context only. User and organization come from the server session (callers pass the
 * already-resolved ids); assignments, plans and reads use the session client so existing RLS applies.
 * Evidence is the same reviewed set /inicio already uses, so both read one source. */
export async function loadHomeRecommendations(userId:string,organizationId:string|null,evidence:readonly CompetencyEvidence[],profile:JobProfile|null,locale:string,now=new Date()):Promise<HomeRecommendations|null>{
 if(!adaptiveAcademyEnabled())return null;
 try{
  const supabase=await createServerSupabase();
  const courses=await listPublishedCourses();if(!courses)return {status:'unavailable'};
  const empty={data:[],error:null};
  const feedbackQuery=supabase.from('learning_recommendation_feedback').select('id,recommendation_id,activity_key,competency,action,until,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(500);
  const [assignments,plans,reads,feedback]=await Promise.all([
   organizationId&&courses.length?supabase.from('organization_course_assignments').select('course_id,competency,organization_id,revoked_at').eq('organization_id',organizationId).eq('user_id',userId).is('revoked_at',null).limit(200):empty,
   organizationId?supabase.from('learning_development_plans').select('id,organization_id,user_id,state,goals').eq('organization_id',organizationId).eq('user_id',userId).eq('state','accepted').limit(20):empty,
   courses.length?supabase.from('course_lesson_reads').select('version_id,module_index,lesson_index').eq('user_id',userId).in('version_id',courses.map(c=>c.versionId)).limit(5000):empty,
   organizationId?feedbackQuery.eq('organization_id',organizationId):feedbackQuery.is('organization_id',null),
  ]);
  // A partial source could hide a completed course or an accepted plan: show nothing rather than a wrong priority.
  if(assignments.error||plans.error||reads.error)return {status:'unavailable'};
  const sources=assembleSources({userId,organizationId,detroid:detroidEnabled(),
   courses:courses.map(c=>({courseId:c.courseId,slug:c.slug,versionId:c.versionId,version:c.version,title:c.content.title,lessons:c.content.modules.reduce((n,m)=>n+m.lessons.length,0)})),
   assignments:assignments.data??[],plans:plans.data??[],reads:reads.data??[]});
  const scoped=evidence.filter(e=>e.user_id===userId&&e.organization_id===organizationId);
  // Until the DRAFT table is installed the read fails: proposals still work, but controls are hidden.
  const dismissed=feedback.error?[]:activeFeedback((feedback.data??[]) as FeedbackRow[],now.toISOString());
  return {status:'ready',organizationId,feedback:!feedback.error,hidden:hiddenView(dismissed,sources.catalog),items:recommend({...sources,dismissed,profile:competencyProfile([...scoped],profile,now),locale:locale.slice(0,2),now:now.toISOString()})};
 }catch{return {status:'unavailable'};}
}
