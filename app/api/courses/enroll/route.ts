import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isSlug,publishedCoursesEnabled} from '../../../../lib/published-courses';
import {getPublishedCourse} from '../../../../lib/published-courses-server';
import {enrollmentErrorCode} from '../../../../lib/course-enrollments';

/** Inscribirme o darme de baja de un curso publicado. La persona sale de la sesión; el SQL decide y evita duplicados. */
export async function POST(req:Request){
 if(!publishedCoursesEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const session=await workspaceUser();if(!session)return Response.json({error:'UNAUTHENTICATED'},{status:401});
 const rate=await consumeRateLimit('course-enroll:'+session.user.id,40,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,1024).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const slug=String(form.get('slug')??''),action=String(form.get('action')??''),from=String(form.get('from')??'');
 if(!isSlug(slug)||!['enroll','withdraw'].includes(action))return Response.json({error:'INVALID_COURSE'},{status:400});
 const back=(p:Record<string,string>)=>{const u=new URL(from==='course'?'/courses/'+slug:'/courses',req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const course=await getPublishedCourse(slug);
 if(!course)return back({error:course===null?'COURSE_UNAVAILABLE':'ENROLLMENT_FAILED'});
 const {error}=await createAdminSupabase().rpc(action==='enroll'?'course_enroll':'course_withdraw',{p_actor:session.user.id,p_course:course.courseId});
 return error?back({error:enrollmentErrorCode(error.message)}):back({done:action});
}
