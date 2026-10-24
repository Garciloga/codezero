import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {isSlug,parseLessonRef,publishedCoursesEnabled} from '../../../../lib/published-courses';

const KNOWN=['PREREQUISITES_REQUIRED','COURSE_UNAVAILABLE','LESSON_NOT_FOUND'];
/** AC-07 · Alumno: marcar o desmarcar una lección como leída. La identidad sale de la sesión. */
export async function POST(req:Request){
 if(!publishedCoursesEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const session=await workspaceUser();if(!session)return Response.json({error:'UNAUTHENTICATED'},{status:401});
 const rate=await consumeRateLimit('course-reads:'+session.user.id,120,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,2048).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const slug=String(form.get('slug')??''),version=String(form.get('version_id')??''),action=String(form.get('action')??'read');
 const ref=parseLessonRef(form.get('module'),form.get('lesson'));
 if(!isSlug(slug)||!isUuid(version)||!ref||!['read','unread'].includes(action))return Response.json({error:'INVALID_LESSON'},{status:400});
 const back=(p:Record<string,string>)=>{const u=new URL('/courses/'+slug,req.url);u.searchParams.set('m',String(ref.module));u.searchParams.set('l',String(ref.lesson));for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 if(action==='unread'){
  const {error}=await session.supabase.from('course_lesson_reads').delete().eq('user_id',session.user.id).eq('version_id',version).eq('module_index',ref.module).eq('lesson_index',ref.lesson);
  return error?back({error:'SAVE_FAILED'}):back({done:'unread'});
 }
 const {error}=await createAdminSupabase().rpc('mark_course_lesson_read',{p_actor:session.user.id,p_version:version,p_module:ref.module,p_lesson:ref.lesson});
 return error?back({error:KNOWN.find(k=>error.message?.includes(k))??'SAVE_FAILED'}):back({done:'read'});
}
