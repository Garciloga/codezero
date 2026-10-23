import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {modulesFromForm} from '../../../../lib/course-editorial';
import {parsePlaybookContent,playbooksEnabled} from '../../../../lib/company-playbooks';
import {parseLessonRef} from '../../../../lib/published-courses';

const KNOWN=['FORBIDDEN','INVALID_PLAYBOOK','PLAYBOOK_LIMIT','NOT_FOUND','INVALID_TRANSITION','STEP_NOT_FOUND'];
/** Playbooks propios: guardar, publicar, archivar y marcar pasos. Toda autorización se repite en SQL. */
export async function POST(req:Request){
 if(!workspaceEnabled()||!playbooksEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('playbooks:'+session.user.id,120,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,250000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),playbook=String(form.get('playbook_id')??''),action=String(form.get('action')??'');
 if(!isUuid(org)||(playbook&&!isUuid(playbook)))return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id,base='/teams/'+org+'/playbooks';
 const err=(e:{message?:string})=>KNOWN.find(k=>e.message?.includes(k))??'SAVE_FAILED';
 const back=(path:string,p:Record<string,string>)=>{const u=new URL(path,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 if(action==='save'){
  const content=parsePlaybookContent({title:String(form.get('title')??''),summary:String(form.get('summary')??''),audience:String(form.get('audience')??''),
   modules:modulesFromForm(form.getAll('module_title').map(String),form.getAll('module_body').map(String))});
  const editPath=playbook?base+'/'+playbook+'/edit':base+'/new';
  if(!content)return back(editPath,{error:'INVALID_PLAYBOOK'});
  const {data,error}=await admin.rpc('save_company_playbook',{p_org:org,p_actor:actor,p_playbook:playbook||null,p_content:content});
  return error?back(editPath,{error:err(error)}):back(base+'/'+data,{done:'save'});
 }
 if(!playbook)return new Response(null,{status:400});
 if(action==='publish'||action==='archive'){
  const {error}=await admin.rpc('transition_company_playbook',{p_org:org,p_actor:actor,p_playbook:playbook,p_action:action});
  return error?back(base+'/'+playbook,{error:err(error)}):back(action==='archive'?base:base+'/'+playbook,{done:action});
 }
 if(action==='read'){
  const ref=parseLessonRef(form.get('module'),form.get('lesson'));if(!ref)return new Response(null,{status:400});
  const {error}=await admin.rpc('mark_playbook_step_read',{p_org:org,p_actor:actor,p_playbook:playbook,p_module:ref.module,p_lesson:ref.lesson});
  return back(base+'/'+playbook,error?{error:err(error),m:String(ref.module),l:String(ref.lesson)}:{done:'read',m:String(ref.module),l:String(ref.lesson)});
 }
 return new Response(null,{status:400});
}
