import 'server-only';
import {trainingPlanContext} from './training-plans-server';
import {listPublishedCourses} from './published-courses-server';
import {courseProgress} from './published-courses';
import {assignmentStatus,type AssignmentStatus} from './course-assignments';
export type AssignmentRow={id:string;user_id:string;name:string;course_id:string;course_title:string;course_slug:string|null;competency:string;emphasis:string;due_at:string;read:number;total:number;status:AssignmentStatus};
/**
 * Manager view. People come from the actor's own RLS view (trainingPlanContext); assignments and
 * lesson reads are read server-side only for those people and only as counts, never lesson by lesson.
 */
export async function courseAssignmentContext(org:string){
 const c=await trainingPlanContext(org);if(!c)return null;
 const [courses,teams]=await Promise.all([listPublishedCourses(),c.supabase.from('organization_teams').select('id,name').eq('organization_id',org).order('name')]);
 if(!courses||teams.error)throw Error('COURSE_ASSIGNMENTS_UNAVAILABLE');
 const ids=c.people.map(p=>p.user_id);
 const assigned=ids.length?await c.admin.from('organization_course_assignments').select('id,user_id,course_id,competency,emphasis,due_at').eq('organization_id',org).is('revoked_at',null).in('user_id',ids).order('due_at').limit(2000):{data:[],error:null};
 if(assigned.error)throw Error('COURSE_ASSIGNMENTS_UNAVAILABLE');
 const byCourse=new Map(courses.map(x=>[x.courseId,x]));
 const rows=assigned.data??[],users=[...new Set(rows.map(r=>r.user_id))];
 const reads=users.length&&courses.length?await c.admin.from('course_lesson_reads').select('user_id,version_id,module_index,lesson_index').in('user_id',users).in('version_id',courses.map(x=>x.versionId)).limit(20000):{data:[],error:null};
 if(reads.error)throw Error('COURSE_ASSIGNMENTS_UNAVAILABLE');
 const now=Date.now();
 const list:AssignmentRow[]=rows.map(r=>{const course=byCourse.get(r.course_id);
  const p=course?courseProgress(course.content,(reads.data??[]).filter(x=>x.user_id===r.user_id&&x.version_id===course.versionId).map(x=>({module:x.module_index,lesson:x.lesson_index}))):{read:0,total:0};
  return {...r,name:c.names.get(r.user_id)??'—',course_title:course?.content.title??'Curso no publicado',course_slug:course?.slug??null,read:p.read,total:p.total,status:assignmentStatus(p.read,p.total,r.due_at,now)};});
 return {...c,courses:courses.map(x=>({id:x.courseId,title:x.content.title,slug:x.slug})),teams:teams.data??[],assignments:list};
}
