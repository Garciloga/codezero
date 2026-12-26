import {notificationOrganizationAdminContext} from '../../../../../../lib/notification-org-server';
import {notificationEmailSandboxEnabled} from '../../../../../../lib/notification-email-policy.mjs';
import {validNotificationCategory,validNotificationLocale,validateNotificationTemplate} from '../../../../../../lib/notification-delivery-policy.mjs';
import {trustedWorkspaceMutation} from '../../../../../../lib/workspace-sandbox';
import {supportSession} from '../../../../../../lib/support-session';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
type RouteCtx={params:Promise<{organizationId:string}>};
export async function POST(req:Request,{params}:RouteCtx){
 if(!notificationEmailSandboxEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)||await supportSession())return new Response(null,{status:403,headers});
 const {organizationId}=await params;
 let context;
 try{context=await notificationOrganizationAdminContext(organizationId);}
 catch{return new Response(null,{status:503,headers});}
 if(!context)return new Response(null,{status:403,headers});
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return new Response(null,{status:413,headers});}
 const action=String(form.get('action')??''),category=form.get('category'),locale=form.get('locale');
 if(!validNotificationCategory(category)||!validNotificationLocale(locale)||!['save','remove'].includes(action))
  return new Response(null,{status:400,headers});
 try{if(!(await consumeRateLimit('notices-admin:'+context.session.user.id,12,600)).allowed)return new Response(null,{status:429,headers});}
 catch{return new Response(null,{status:503,headers});}
 let resultError;
 try{
  if(action==='save'){
   const value=validateNotificationTemplate(form.get('subject'),form.get('body'));
   if(!value)return new Response(null,{status:400,headers});
   const {error}=await context.admin.from('notification_email_templates').upsert({
    organization_id:organizationId,category,locale,...value,
    updated_by:context.session.user.id,updated_at:new Date().toISOString()
   },{onConflict:'organization_id,category,locale'});
   resultError=error;
  }else{
   const {error}=await context.admin.from('notification_email_templates').delete()
    .eq('organization_id',organizationId).eq('category',category).eq('locale',locale);
   resultError=error;
  }
 }catch{return new Response(null,{status:503,headers});}
 const outcome=resultError?'error':action==='save'?'saved':'removed';
 return Response.redirect(new URL(`/notifications/organization/${organizationId}?result=${outcome}`,req.url),303);
}
