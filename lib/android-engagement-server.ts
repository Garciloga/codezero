import 'server-only';
import {positionState} from './position-server';
import {positionProgram} from './position-curriculum';
import {hasCustomerSuccessCourse} from './customer-success-course';
import {downloadableLessons,contentRevision} from './android-engagement';
import {publishedCoursesEnabled} from './published-courses';
import {listPublishedCourses} from './published-courses-server';
import {unmetPrerequisites} from './course-prerequisites';
import type {workspaceUser} from './workspace-server';
type Session=NonNullable<Awaited<ReturnType<typeof workspaceUser>>>;
export async function positionDownload(locale:'es'|'en',organizationId:string|null){
 const state=await positionState(organizationId);if(!state)return null;
 const program=positionProgram(state.position);if(!program)return null;
 const revisions=Object.fromEntries(state.submissions.filter(s=>s.key).map(s=>[s.key!,s.id]));
 const lessons=downloadableLessons(program,{...state.progress[program.key],completed:state.completed,attempted:new Set(),pendingReview:new Set(),entitled:hasCustomerSuccessCourse(state.session.profile)},locale,revisions,organizationId);
 return {state,program,lessons};
}
/** The session, memberships and assigned versions determine the bundle, never client-selected tenants. */
export async function engagementBundle(session:Session,locale:'es'|'en'){
 const memberships=await session.supabase.from('organization_memberships').select('organization_id').eq('user_id',session.user.id).eq('active',true).limit(201);
 if(memberships.error||(memberships.data?.length??0)>200)throw Error('SCOPES_UNAVAILABLE');
 const ids=(memberships.data??[]).map(m=>m.organization_id as string);
 const organizations=ids.length?await session.supabase.from('organizations').select('id,name').in('id',ids).eq('active',true):{data:[],error:null};
 if(organizations.error)throw Error('SCOPES_UNAVAILABLE');
 const scopes=[{organizationId:null as string|null,name:'Personal'},...(organizations.data??[]).map(o=>({organizationId:o.id as string,name:o.name as string}))];
 const lessons:Record<string,unknown>[]=[];
 for(const scope of scopes){
  const current=await positionDownload(locale,scope.organizationId);
  if(current)lessons.push(...current.lessons.map(l=>({...l,scopeName:scope.name})));
 }
 if(publishedCoursesEnabled()){
  const courses=await listPublishedCourses();if(!courses)throw Error('COURSES_UNAVAILABLE');
  const assigned=await session.supabase.from('organization_course_assignments').select('course_id,organization_id').eq('user_id',session.user.id).is('revoked_at',null).limit(2001);
  if(assigned.error||(assigned.data?.length??0)>2000)throw Error('ASSIGNMENTS_UNAVAILABLE');
  const active=new Set(scopes.map(s=>s.organizationId).filter(Boolean));
  for(const course of courses){
   const reads=await session.supabase.from('course_lesson_reads').select('module_index,lesson_index').eq('user_id',session.user.id).eq('version_id',course.versionId);
   if(reads.error)throw Error('READS_UNAVAILABLE');
   const refs=(reads.data??[]).map(r=>({module:r.module_index,lesson:r.lesson_index}));
   const courseScopes=[null,...new Set((assigned.data??[]).filter(a=>a.course_id===course.courseId&&active.has(a.organization_id)).map(a=>a.organization_id as string))];
   for(const organizationId of courseScopes)course.content.modules.forEach((module,mi)=>module.lessons.forEach((lesson,li)=>{
    if(unmetPrerequisites(course.content,{module:mi,lesson:li},refs).length)return;
    const key=`course:${course.versionId}:${mi}:${li}`;
    lessons.push({key,cacheKey:(organizationId??'personal')+':'+key,organizationId,scopeName:scopes.find(s=>s.organizationId===organizationId)?.name??'',kind:'course',slug:course.slug,versionId:course.versionId,module:mi,lessonIndex:li,position:'published',
     title:lesson.title,lesson:lesson.body,objective:course.content.summary,example:'',task:'',template:'',questions:[],contentRevision:contentRevision({version:course.versionId,lesson}),baseRevision:course.versionId,completed:refs.some(r=>r.module===mi&&r.lesson===li),href:`/courses/${course.slug}?m=${mi}&l=${li}`});
   }));
  }
 }
 return {accountId:session.user.id,locale,downloadedAt:Date.now(),scopes,lessons};
}
