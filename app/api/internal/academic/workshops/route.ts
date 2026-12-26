import {editorialSession} from '../../../../../lib/course-editorial-access';
import {createAdminSupabase} from '../../../../../lib/admin';
import {workspaceUser} from '../../../../../lib/workspace-server';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {ADMIN_ACTIONS,parseWorkshop,workshopTransition,workshopsEnabled} from '../../../../../lib/workshops';

/**
 * AC-08 · Equipo interno: crear y cambiar de estado (academic.edit). Asistencia: solo la persona
 * facilitadora o el dueño, comprobado de nuevo en SQL; nadie confirma su propia asistencia.
 */
export async function POST(req:Request){
 if(!workshopsEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const form=await boundedForm(req,20000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const action=String(form.get('action')??''),workshop=String(form.get('workshop_id')??'');
 const back=(p:Record<string,string>)=>{const u=new URL('/internal/academic/workshops',req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 if(action==='attendance'){
  const session=await workspaceUser();if(!session)return Response.json({error:'UNAUTHENTICATED'},{status:401});
  const user=String(form.get('user_id')??''),value=String(form.get('attendance')??'');
  if(!isUuid(workshop)||!isUuid(user))return Response.json({error:'INVALID_INPUT'},{status:400});
  const {error}=await createAdminSupabase().rpc('workshop_confirm_attendance',{p_actor:session.user.id,p_workshop:workshop,p_user:user,p_attendance:value});
  return error?back({w:workshop,error:['FORBIDDEN','SELF_CONFIRMATION','NOT_STARTED','NOT_REGISTERED','INVALID_ATTENDANCE'].find(k=>error.message?.includes(k))??'SAVE_FAILED'}):back({w:workshop,done:'attendance'});
 }
 const s=await editorialSession('academic.edit',workshopsEnabled());if(!s)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('workshop-admin:'+s.user.id,60,3600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 if(action==='create'){
  const input=parseWorkshop(Object.fromEntries(form.entries()));if(!input)return back({error:'INVALID_WORKSHOP'});
  const {data,error}=await s.admin.from('workshops').insert({...input,facilitator_id:s.user.id,created_by:s.user.id}).select('id').single();
  return error||!data?back({error:error?.code==='23505'?'SLUG_TAKEN':'SAVE_FAILED'}):back({w:data.id,done:'create'});
 }
 if(!(ADMIN_ACTIONS as readonly string[]).includes(action)||!isUuid(workshop))return Response.json({error:'UNKNOWN_ACTION'},{status:400});
 const expected=String(form.get('expected')??''),to=workshopTransition(expected,action);
 if(!to)return back({w:workshop,error:'INVALID_TRANSITION'});
 // Expected state in the filter: a concurrent change makes this a no-op instead of a silent overwrite.
 const {data,error}=await s.admin.from('workshops').update({state:to,updated_at:new Date().toISOString()}).eq('id',workshop).eq('state',expected).select('id');
 return error?back({w:workshop,error:'SAVE_FAILED'}):!data?.length?back({w:workshop,error:'STALE_STATE'}):back({w:workshop,done:action});
}
