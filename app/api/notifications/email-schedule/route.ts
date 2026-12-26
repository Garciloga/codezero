import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {notificationEmailSandboxEnabled,validNotificationUser} from '../../../../lib/notification-email-policy.mjs';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {supportSession} from '../../../../lib/support-session';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
/** Only the logged-in user can cancel their own unclaimed future QA email. */
export async function POST(req:Request){
 if(!notificationEmailSandboxEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)||await supportSession())return new Response(null,{status:403,headers});
 let form:FormData;
 try{form=await boundedForm(req,1024);}catch{return new Response(null,{status:413,headers});}
 if(form.get('action')!=='cancel'||form.getAll('id').length!==1)return new Response(null,{status:400,headers});
 const job=form.get('id');
 if(!validNotificationUser(job))return new Response(null,{status:400,headers});
 let session;
 try{session=await workspaceUser();}catch{return new Response(null,{status:503,headers});}
 if(!session)return new Response(null,{status:401,headers});
 if(session.profile.status!=='active')return new Response(null,{status:403,headers});
 try{
  if(!(await consumeRateLimit('notification-email-cancel:'+session.user.id,12,600)).allowed)return new Response(null,{status:429,headers});
  const {data,error}=await createAdminSupabase().rpc('cancel_notification_email_job',{p_user:session.user.id,p_job:job});
  if(error)return new Response(null,{status:503,headers});
  if(data!==true)return new Response(null,{status:404,headers});
  return Response.redirect(new URL('/notifications/email-settings?correo=cancelado',req.url),303);
 }catch{return new Response(null,{status:503,headers});}
}
