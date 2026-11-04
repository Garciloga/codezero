import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {courseAssignmentsEnabled,parseAssignmentForm} from '../../../../lib/course-assignments';

const KNOWN=['FORBIDDEN_TARGET','FORBIDDEN','INVALID_DUE','INVALID_ASSIGNMENT','INVALID_TARGETS','COURSE_UNAVAILABLE','UNKNOWN_TEAM','NO_TARGETS','NOT_FOUND'];
/** Asignar y revocar cursos publicados. Toda autorización se repite en SQL con organization_access. */
export async function POST(req:Request){
 if(!workspaceEnabled()||!courseAssignmentsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('course-assignments:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,64000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const admin=createAdminSupabase(),err=(e:{message?:string})=>KNOWN.find(k=>e.message?.includes(k))??'SAVE_FAILED';
 // Only a fixed, same-organization return target is permitted; never redirect to a user URL.
 const suiteReturn=form.get('return_to')==='suite360'&&action==='assign';
 const back=(p:Record<string,string>)=>{
  const u=new URL('/teams/'+org+(suiteReturn?'/suite-360':'/courses'),req.url);
  if(suiteReturn)u.searchParams.set('vista','operacion');
  for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);
  return Response.redirect(u,303);
 };
 if(action==='assign'){
  const input=parseAssignmentForm({course:form.get('course_id'),team:form.get('team_id'),targets:form.getAll('target'),competency:form.get('competency'),emphasis:form.get('emphasis'),due:form.get('due_date')});
  if(!input)return back({error:'INVALID_ASSIGNMENT'});
  const {data,error}=await admin.rpc('assign_published_course',{p_org:org,p_actor:session.user.id,p_course:input.course,p_targets:input.targets,p_team:input.team,p_competency:input.competency,p_emphasis:input.emphasis,p_due:input.due});
  return error?back({error:err(error)}):back({done:'assign',n:String(data??0)});
 }
 if(action==='revoke'){
  const id=String(form.get('assignment_id')??'');if(!isUuid(id))return new Response(null,{status:400});
  const {error}=await admin.rpc('revoke_course_assignment',{p_org:org,p_actor:session.user.id,p_assignment:id});
  return error?back({error:err(error)}):back({done:'revoke'});
 }
 return new Response(null,{status:400});
}
