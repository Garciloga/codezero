import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {SKILL_ENDORSEMENT_TAGS} from '../../../../lib/orbit-skill-endorsements';
import {isKudosAction,isKudosTag,kudosErrorCode,kudosMessage,kudosReason} from '../../../../lib/orbit-kudos';
import {companyAdmins,notifyInApp} from '../../../../lib/in-app-notice';
import {orbitPeerEndorsementsEnabled} from '../../../../lib/orbit-peer-feature';

export async function POST(req:Request){
 if(!orbitPeerEndorsementsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const ctx=await workspaceUser();if(!ctx)return new Response(null,{status:401});
 const rate=await consumeRateLimit('skill-endorsement:'+ctx.user.id,15,600);
 if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,8000).catch(()=>null);
 if(!form)return new Response(null,{status:413});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const back=(status:string)=>Response.redirect(new URL('/teams/'+org+'/endorsements?status='+status,req.url),303);
 const db=createAdminSupabase();
 if(action==='consent'){
  const enabled=form.get('enabled')==='yes';
  const {error}=await db.rpc('orbit_set_skill_consent',{p_org:org,p_actor:ctx.user.id,p_enabled:enabled});
  return back(error?'error':'saved');
 }
 if(action==='give'){
  const team=String(form.get('team_id')??''),subject=String(form.get('subject_id')??''),skill=String(form.get('skill')??'');
  if(!isUuid(team)||!isUuid(subject)||!SKILL_ENDORSEMENT_TAGS.some(t=>t.key===skill))return new Response(null,{status:400});
  const {data,error}=await db.rpc('orbit_give_skill_endorsement',{p_org:org,p_team:team,p_actor:ctx.user.id,p_subject:subject,p_skill:skill});
  return back(error?'error':data?'sent':'existing');
 }
 if(action==='kudos'){
  const recipient=String(form.get('recipient_id')??''),skill=String(form.get('skill')??''),key=String(form.get('client_key')??''),message=kudosMessage(form.get('message'));
  if(recipient===ctx.user.id)return back('KUDOS_SELF');
  if(!isUuid(recipient)||!isUuid(key)||!isKudosTag(skill)||!message)return back('KUDOS_INVALID');
  const {data,error}=await db.rpc('orbit_give_kudos',{p_org:org,p_actor:ctx.user.id,p_recipient:recipient,p_skill:skill,p_message:message,p_client_key:key});
  if(error)return back(kudosErrorCode(error.message));
  // El aviso no lleva el mensaje: se lee dentro de la app.
  await notifyInApp(db,[{userId:recipient,dedupe:'kudos:new:'+data,category:'message',title:'Recibiste un kudo',href:'/teams/'+org+'/endorsements'}]);
  return back('kudos-sent');
 }
 if(action==='kudos-act'){
  const id=String(form.get('kudos_id')??''),what=form.get('kudos_action'),reason=what==='report'?kudosReason(form.get('reason')):null;
  if(!isUuid(id)||!isKudosAction(what))return new Response(null,{status:400});
  if(what==='report'&&!reason)return back('KUDOS_REASON_REQUIRED');
  const {data,error}=await db.rpc('orbit_kudos_act',{p_org:org,p_actor:ctx.user.id,p_kudos:id,p_action:what,p_reason:reason});
  if(error)return back(kudosErrorCode(error.message));
  if(what==='report'&&data){
   const {data:k}=await db.from('orbit_kudos').select('sender_id').eq('organization_id',org).eq('id',id).maybeSingle();
   const admins=await companyAdmins(db,org,[ctx.user.id,String(k?.sender_id??'')]);
   await notifyInApp(db,admins.map(userId=>({userId,dedupe:'kudos:report:'+id,category:'operations' as const,title:'Hay un kudo reportado por revisar',href:'/teams/'+org+'/endorsements'})));
  }
  return back('kudos-'+what);
 }
 return new Response(null,{status:400});
}
