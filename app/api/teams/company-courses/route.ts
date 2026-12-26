import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {workspaceEnabled,isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {companyContentFromForm} from '../../../../lib/company-course-content';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';

const ERRORS=['FORBIDDEN_TARGET','FOUR_EYES','FORBIDDEN','INVALID_CONTENT','INVALID_TRANSITION','INVALID_ACTION','INVALID_DUE','INVALID_LESSON','INVALID_TARGETS','INVALID_COURSE','COURSE_UNAVAILABLE','NO_TARGETS','NO_LESSONS','UNKNOWN_TEAM','NOTE_REQUIRED','NOT_FOUND','ASSIGNED_BY_COMPANY','ENROLLMENT_CLOSED'];
export async function POST(req:Request){
 if(!workspaceEnabled()||process.env.GARCILOGA_COMPANY_COURSES!=='1')return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session||session.profile?.status!=='active')return new Response(null,{status:401});
 const rate=await consumeRateLimit('company-courses:'+session.user.id,40,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,190000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),course=String(form.get('course_id')??'');
 const action=String(form.get('action')??'');
 if(!isUuid(org)||(course&&!isUuid(course)))return new Response(null,{status:400});
 const home='/teams/'+org+'/company-courses';
 const redirectTo=(path:string,p:Record<string,string>)=>{
  const u=new URL(path,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);
  return Response.redirect(u,303);
 };
 const errorCode=(e:{message?:string}|null)=>ERRORS.find(x=>e?.message?.includes(x))??'SAVE_FAILED';
 const admin=createAdminSupabase();
 if(['create','save','submit','publish','reject'].includes(action)){
  if(action!=='create'&&!course)return new Response(null,{status:400});
  const content=action==='create'||action==='save'?companyContentFromForm(form,action==='create'):null;
  if((action==='create'||action==='save')&&!content)return redirectTo(course?home+'/'+course:home,{error:'INVALID_CONTENT'});
  const note=String(form.get('note')??'').slice(0,2000);
  const {data,error}=await admin.rpc('company_course_mutate',{
   p_org:org,p_actor:session.user.id,p_course:course||null,p_action:action,p_content:content,p_note:note
  });
  if(error)return redirectTo(course?home+'/'+course:home,{error:errorCode(error)});
  return redirectTo(home+'/'+data,{done:action});
 }
 if(action==='assign'){
  if(!course)return new Response(null,{status:400});
  const team=String(form.get('team_id')??''),due=String(form.get('due_date')??'');
  const targets=[...new Set(form.getAll('target').map(String))];
  if((team&&!isUuid(team))||targets.some(t=>!isUuid(t))||targets.length>500||!/^\d{4}-\d{2}-\d{2}$/.test(due)||(!team&&!targets.length))
   return redirectTo(home+'/'+course,{error:'INVALID_TARGETS'});
  const {data,error}=await admin.rpc('company_course_assign',{
   p_org:org,p_actor:session.user.id,p_course:course,p_targets:targets,p_team:team||null,p_due:due
  });
  return error?redirectTo(home+'/'+course,{error:errorCode(error)}):redirectTo(home+'/'+course,{done:'assigned',count:String(data??0)});
 }
 if(action==='enroll'||action==='withdraw'){
  if(!course)return new Response(null,{status:400});
  const {error}=await admin.rpc(action==='enroll'?'company_course_enroll':'company_course_withdraw',{p_org:org,p_actor:session.user.id,p_course:course});
  // Tras la baja el curso puede dejar de ser visible: se vuelve a la lista.
  const path=form.get('from')==='list'||action==='withdraw'&&!error?home:home+'/'+course;
  return redirectTo(path,error?{error:errorCode(error)}:{done:action});
 }
 if(action==='open'||action==='close'){
  if(!course)return new Response(null,{status:400});
  const {error}=await admin.rpc('company_course_set_open',{p_org:org,p_actor:session.user.id,p_course:course,p_open:action==='open'});
  return redirectTo(home+'/'+course,error?{error:errorCode(error)}:{done:action==='open'?'opened':'closed'});
 }
 if((action==='mark'||action==='unmark')&&!form.get('assignment_id')){
  const index=String(form.get('lesson_index')??'');
  if(!course||!/^\d{1,2}$/.test(index)||Number(index)>11)return new Response(null,{status:400});
  const {error}=await admin.rpc('company_course_own_mark',{p_org:org,p_actor:session.user.id,p_course:course,p_lesson:Number(index),p_mark:action==='mark'});
  return redirectTo(home+'/'+course,error?{error:errorCode(error)}:{done:'progress'});
 }
 if(action==='mark'||action==='unmark'){
  const assignment=String(form.get('assignment_id')??''),index=String(form.get('lesson_index')??'');
  if(!course||!isUuid(assignment)||!/^\d{1,2}$/.test(index)||Number(index)>11)return new Response(null,{status:400});
  const {error}=await admin.rpc('company_course_mark',{
   p_org:org,p_actor:session.user.id,p_assignment:assignment,p_lesson:Number(index),p_mark:action==='mark'
  });
  return redirectTo(home+'/'+course,error?{error:errorCode(error)}:{done:'progress'});
 }
 if(action==='revoke'){
  const assignment=String(form.get('assignment_id')??'');
  if(!course||!isUuid(assignment))return new Response(null,{status:400});
  const {error}=await admin.rpc('company_course_revoke',{p_org:org,p_actor:session.user.id,p_assignment:assignment});
  return redirectTo(home+'/'+course,error?{error:errorCode(error)}:{done:'revoked'});
 }
 return new Response(null,{status:400});
}
