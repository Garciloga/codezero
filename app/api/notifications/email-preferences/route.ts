import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {supportSession} from '../../../../lib/support-session';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {localeContext} from '../../../../lib/localization/server';
import {normalizeEmailNoticeTypes,notificationEmailSandboxEnabled} from '../../../../lib/notification-email-policy.mjs';

const headers={'Cache-Control':'private, no-store'};
export async function POST(req:Request){
 if(!notificationEmailSandboxEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)||await supportSession())return new Response(null,{status:403,headers});
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return new Response(null,{status:413,headers});}
 if(form.get('action')!=='save_email')return new Response(null,{status:400,headers});
 const opt=form.get('opt_in');
 if(opt!==null&&opt!=='1')return new Response(null,{status:400,headers});
 const enabled=normalizeEmailNoticeTypes(form.getAll('enabled'));
 if(!enabled)return new Response(null,{status:400,headers});
 let ctx;
 try{ctx=await workspaceUser();}catch{return new Response(null,{status:503,headers});}
 if(!ctx)return new Response(null,{status:401,headers});
 if(ctx.profile.status!=='active'||!ctx.user.email_confirmed_at)return new Response(null,{status:403,headers});
 try{
  const rate=await consumeRateLimit('email-pref:'+ctx.user.id,10,600);
  if(!rate.allowed)return new Response(null,{status:429,headers});
  const {locale}=await localeContext();
  const {error}=await createAdminSupabase().from('notification_email_preferences').upsert({
   user_id:ctx.user.id,opted_in:opt==='1',enabled_types:opt==='1'?enabled:[],
   locale,updated_at:new Date().toISOString()
  },{onConflict:'user_id'});
  return Response.redirect(new URL('/notifications/email-settings?correo='+(error?'error':'guardado'),req.url),303);
 }catch{return Response.redirect(new URL('/notifications/email-settings?correo=error',req.url),303);}
}
