import 'server-only';
import {publishedCoursesEnabled} from './published-courses';
import {listPublishedCourses} from './published-courses-server';
import {getServerUser,createServerSupabase} from './supabase-server';
import {readWorkspacePages} from './workspace-pages';
import {courseDashboardSnapshot,type DashboardRead} from './dashboard-learning';
/** Published catalog only; own versioned reads use the session client and existing RLS. */
export async function loadDashboardCourses(){
 if(!publishedCoursesEnabled())return null;
 const {data:{user},error}=await getServerUser();
 if(error||!user)return courseDashboardSnapshot(null,null);
 try{
  const courses=await listPublishedCourses();if(!courses)return courseDashboardSnapshot(null,null);
  if(!courses.length)return courseDashboardSnapshot([],[]);
  const supabase=await createServerSupabase();
  const result=await readWorkspacePages<DashboardRead>((start,end)=>supabase.from('course_lesson_reads').select('version_id,module_index,lesson_index').eq('user_id',user.id).in('version_id',courses.map(c=>c.versionId)).order('version_id').order('module_index').order('lesson_index').range(start,end));
  return courseDashboardSnapshot(courses,result.error?null:result.data);
 }catch{return courseDashboardSnapshot(null,null);}
}
