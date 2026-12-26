import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isReadiness} from '../../../../lib/succession';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';

const KNOWN=['SELF_NOMINATION','HOLDER','INVALID_TARGET','INVALID_HOLDER','INVALID_PLAN','NOT_NOMINATED','NOT_FOUND','FORBIDDEN'];
/** B3.7: critical roles, nominations (owner/admin) and the candidate's own answer. */
export async function POST(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('succession:'+session.user.id,40,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,20000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??''),role=String(form.get('role_id')??'');
 if(!isUuid(org)||(role&&!isUuid(role)))return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id;
 const back=(p:Record<string,string>)=>{const u=new URL(`/teams/${org}/succession`,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const done=(e:{message?:string}|null,ok:string)=>e?back({error:KNOWN.find(k=>e.message?.includes(k))??'SAVE_FAILED'}):back({done:ok});
 if(action==='role'||action==='archive'){
  const name=String(form.get('name')??'').trim(),why=String(form.get('why_critical')??'').trim(),position=String(form.get('position_key')??''),holder=String(form.get('holder_id')??'');
  if(action==='role'&&(name.length<3||name.length>120||why.length<10||why.length>1500||(position&&!Object.hasOwn(ROLE_WORKFLOWS,position))||(holder&&!isUuid(holder))))return back({error:'INVALID_ROLE'});
  if(action==='archive'&&!role)return new Response(null,{status:400});
  const current=action==='archive'?(await admin.from('succession_roles').select('name,position_key,why_critical,holder_id').eq('id',role).eq('organization_id',org).maybeSingle()).data:null;
  if(action==='archive'&&!current)return back({error:'NOT_FOUND'});
  const {error}=await admin.rpc('succession_role_save',{p_org:org,p_actor:actor,p_role:role||null,p_name:current?.name??name,p_position:current?.position_key??position,p_why:current?.why_critical??why,p_holder:current?current.holder_id:(holder||null),p_archive:action==='archive'});
  return done(error,action);
 }
 if(action==='nominate'||action==='remove'){
  const user=String(form.get('user_id')??''),readiness=String(form.get('readiness')??'developing'),note=String(form.get('readiness_note')??'').trim(),plan=String(form.get('training_plan_id')??'');
  if(!isUuid(role)||!isUuid(user)||(plan&&!isUuid(plan)))return new Response(null,{status:400});
  if(action==='nominate'&&(!isReadiness(readiness)||note.length<10||note.length>2000))return back({error:'INVALID_NOMINATION'});
  const {error}=await admin.rpc('succession_nominate',{p_org:org,p_actor:actor,p_role:role,p_user:user,p_readiness:readiness,p_note:note||'Retirada de la nominación',p_plan:plan||null,p_remove:action==='remove'});
  return done(error,action);
 }
 if(action==='accept'||action==='decline'){
  if(!isUuid(role))return new Response(null,{status:400});
  const {error}=await admin.rpc('succession_respond',{p_org:org,p_actor:actor,p_role:role,p_accept:action==='accept'});return done(error,action);
 }
 return new Response(null,{status:400});
}
