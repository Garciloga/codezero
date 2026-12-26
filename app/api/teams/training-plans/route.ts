import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {parsePlanForm} from '../../../../lib/training-plans';

const KNOWN=['FORBIDDEN_TARGET','FORBIDDEN','INVALID_DUE','INVALID_ACTIVITIES','INVALID_TARGETS','INVALID_OWNER','NOT_EDITABLE','NOT_FOUND','CLOSED','NO_TARGETS','INVALID_TRANSITION'];
/** B3.2: guardar, activar y cerrar planes. Toda autorización se repite en SQL con organization_access. */
export async function POST(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('training-plans:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,64000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),plan=String(form.get('plan_id')??''),action=String(form.get('action')??'');
 if(!isUuid(org)||(plan&&!isUuid(plan)))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const back=(path:string,p:Record<string,string>)=>{const u=new URL(path,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const fromSuite=form.get('return_to')==='suite360'&&action==='save';
 const list='/teams/'+org+'/plans',err=(e:{message?:string})=>KNOWN.find(k=>e.message?.includes(k))??'SAVE_FAILED';
 if(action==='save'){
  const input=parsePlanForm({name:form.get('name'),objective:form.get('objective'),owner:form.get('owner_id'),due:form.get('due_date'),activities:form.getAll('activity'),targets:form.getAll('target')});
  if(!input)return back(plan?list+'/'+plan:list,{error:'INVALID_PLAN'});
  const {data,error}=await admin.rpc('save_training_plan',{p_org:org,p_actor:session.user.id,p_plan:plan||null,p_name:input.name,p_objective:input.objective,p_owner:input.owner,p_due:input.due,p_activities:input.activities,p_targets:input.targets});
  if(fromSuite)return error?back('/teams/'+org+'/suite-360',{vista:'operacion',op:'plan',error:err(error)}):back('/teams/'+org+'/suite-360',{vista:'operacion',op:'plan',done:'save'});
  return error?back(plan?list+'/'+plan:list,{error:err(error)}):back(list+'/'+data,{done:'save'});
 }
 if(!plan)return new Response(null,{status:400});
 if(action==='activate'){const {data,error}=await admin.rpc('activate_training_plan',{p_org:org,p_actor:session.user.id,p_plan:plan});return error?back(list+'/'+plan,{error:err(error)}):back(list+'/'+plan,{done:'activate',n:String(data??0)});}
 if(action==='close'){const {error}=await admin.rpc('close_training_plan',{p_org:org,p_actor:session.user.id,p_plan:plan});return error?back(list+'/'+plan,{error:err(error)}):back(list+'/'+plan,{done:'close'});}
 return new Response(null,{status:400});
}
