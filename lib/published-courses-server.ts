import 'server-only';
import {createAdminSupabase} from './admin';
import {parseCourseContent,type CourseContent} from './course-editorial';
export type PublishedCourse={courseId:string;slug:string;versionId:string;version:number;publishedAt:string;content:CourseContent};
type Row={id:string;course_id:string;version:number;content:unknown;updated_at:string;course_drafts:{slug:string;archived_at:string|null}|{slug:string;archived_at:string|null}[]|null};
const SELECT='id,course_id,version,content,updated_at,course_drafts!inner(slug,archived_at)';
function toCourse(r:Row):PublishedCourse|null{
 const course=Array.isArray(r.course_drafts)?r.course_drafts[0]:r.course_drafts;
 const content=parseCourseContent(r.content);
 // Content is re-validated on read: an invalid stored version is hidden instead of rendered.
 return course&&!course.archived_at&&content?{courseId:r.course_id,slug:course.slug,versionId:r.id,version:r.version,publishedAt:r.updated_at,content}:null;
}
/** Only the published version of each non-archived course; drafts and reviews never leave the server. */
export async function listPublishedCourses(){
 const {data,error}=await createAdminSupabase().from('course_draft_versions').select(SELECT).eq('state','published').is('course_drafts.archived_at',null).order('updated_at',{ascending:false}).limit(100);
 if(error)return null;
 return ((data??[]) as unknown as Row[]).map(toCourse).filter((c):c is PublishedCourse=>Boolean(c));
}
export async function getPublishedCourse(slug:string){
 const {data,error}=await createAdminSupabase().from('course_draft_versions').select(SELECT).eq('state','published').eq('course_drafts.slug',slug).is('course_drafts.archived_at',null).maybeSingle();
 if(error)return undefined;
 return data?toCourse(data as unknown as Row):null;
}
