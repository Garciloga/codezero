import {serverTranslator} from '../../../lib/localization/server';
import {loadNotices} from '../../../lib/notifications-server';
import {NOTICE_TYPES} from '../../../lib/notification-types';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {boundedForm} from '../../../lib/bounded-form';
import {createAdminSupabase} from '../../../lib/admin';
import {supportSession} from '../../../lib/support-session';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {workspaceUser} from '../../../lib/workspace-server';
import {disabledFromEnabled} from '../../../lib/notice-preference-values';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){try{const d=await loadNotices();const t=d?await serverTranslator():null;return d?Response.json({notices:d.notices.map(n=>({...n,title:t!(n.title)})),incomplete:Boolean(d.unavailable?.length)},{headers}):new Response(null,{status:401,headers});}catch{return Response.json({error:'NOTIFICATIONS_UNAVAILABLE'},{status:503,headers});}}
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 let form:FormData;try{form=await boundedForm(req,16000);}catch{return new Response(null,{status:413,headers});}
 const action=String(form.get('action')??'');
 // Preferences are independent of the notification feed: an unrelated ticket,
 // invitation or review error must not prevent the user changing these settings.
 if(action==='preferences'){
  let session;try{session=await workspaceUser();}catch{return new Response(null,{status:503,headers});}
  if(!session)return new Response(null,{status:401,headers});
  try{if(!(await consumeRateLimit('notices:'+session.user.id,30,600)).allowed)return new Response(null,{status:429,headers});}
  catch{return new Response(null,{status:503,headers});}
  const requested=form.getAll('enabled');
  if(requested.some(value=>typeof value!=='string'||!Object.hasOwn(NOTICE_TYPES,value)))
   return new Response(null,{status:400,headers});
  const disabled=disabledFromEnabled(requested as string[],Object.keys(NOTICE_TYPES));
  let error;try{
   ({error}=await createAdminSupabase().from('notice_preferences').upsert(
    {user_id:session.user.id,disabled_types:disabled,updated_at:new Date().toISOString()},
    {onConflict:'user_id'}
   ));
  }catch{return Response.redirect(new URL('/ajustes?avisos=error#avisos',req.url),303);}
  return Response.redirect(new URL(error?'/ajustes?avisos=error#avisos':'/ajustes?avisos=guardado#avisos',req.url),303);
 }
 if(action!=='read'&&action!=='read_all')return new Response(null,{status:400,headers});
 let d;try{d=await loadNotices();}catch{return new Response(null,{status:503,headers});}
 if(!d)return new Response(null,{status:401,headers});
 try{if(!(await consumeRateLimit('notices:'+d.session.user.id,30,600)).allowed)return new Response(null,{status:429,headers});}
 catch{return new Response(null,{status:503,headers});}
 const ids=action==='read_all'?d.notices.filter(n=>!n.read).map(n=>n.id):[String(form.get('id'))];
 if(ids.some(id=>!d.notices.some(n=>n.id===id)))return new Response(null,{status:400,headers});
 let error;
 if(ids.length)try{
  ({error}=await createAdminSupabase().from('notice_read_states').upsert(
   ids.map(event_key=>({user_id:d.session.user.id,event_key,read_at:new Date().toISOString()})),
   {onConflict:'user_id,event_key'}
  ));
 }catch{return new Response(null,{status:503,headers});}
 if(error)return new Response(null,{status:503,headers});
 return Response.redirect(new URL('/notifications',req.url),303);
}

